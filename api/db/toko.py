"""Sesi dan isi toko simulasi. Semua kueri berparameter dan dibatasi sesi yang belum kedaluwarsa."""

import hashlib
import os
import secrets
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from psycopg.types.json import Jsonb

from db import Koneksi
from engine.margin import BIAYA_PROSES, TARIF_BAWAAN, hitung_margin
from schemas import BiayaProduk, Constraints, FeeRule, ImportRequest, ProductRow, Toko

UMUR_DETIK = 48 * 3600
BATAS_JALAN = 10
BATAS_IMPOR = 60


class LewatBatas(Exception):
    """Pesannya ditampilkan ke penjual."""


@dataclass(frozen=True)
class Sesi:
    id: UUID
    versi: int
    batas: Constraints
    biaya_proses: int
    contoh: bool
    expires_at: datetime


def _sidik(teks: str) -> bytes:
    return hashlib.sha256(teks.encode()).digest()


def cari_sesi(conn: Koneksi, token: str | None) -> Sesi | None:
    if not token:
        return None
    b = conn.execute("SELECT * FROM sessions WHERE token_hash = %s AND expires_at > now()", (_sidik(token),)).fetchone()
    return b and Sesi(
        id=b["id"],
        versi=b["versi"],
        batas=Constraints(target_margin_bp=b["target_margin_bp"], maks_naik_bp=b["maks_naik_bp"]),
        biaya_proses=b["biaya_proses"],
        contoh=b["contoh"],
        expires_at=b["expires_at"],
    )


def buat_sesi(conn: Koneksi, isi: ImportRequest, lama: Sesi | None) -> str:
    """Simpan impor sebagai sesi baru dan hapus sesi lama. Yang tersimpan hanya sidik tokennya."""
    token = secrets.token_urlsafe(32)
    with conn.transaction():
        if lama:
            hapus_sesi(conn, lama.id)
        sesi = conn.execute(
            """INSERT INTO sessions (token_hash, contoh, target_margin_bp, maks_naik_bp, biaya_proses)
               VALUES (%s, %s, %s, %s, %s) RETURNING id""",
            (_sidik(token), isi.contoh, isi.batas.target_margin_bp, isi.batas.maks_naik_bp, BIAYA_PROSES),
        ).fetchone()["id"]
        conn.execute(
            """INSERT INTO products
               SELECT %s, x.* FROM jsonb_to_recordset(%s) AS x(
                 sku text, urutan int, nama text, harga_awal bigint, harga_jual bigint, unit int, pesanan numeric,
                 voucher_unit bigint, retur_unit int, hpp bigint, kemasan bigint, iklan_total bigint,
                 biaya_retur_total bigint)""",
            (sesi, Jsonb([p.model_dump(mode="json") | {"urutan": i} for i, p in enumerate(isi.produk)])),
        )
        _isi_tarif(conn, sesi, TARIF_BAWAAN)
    return token


def hapus_sesi(conn: Koneksi, sesi: UUID) -> None:
    with conn.transaction():
        _hapus_checkpoint(conn, "SELECT id::text FROM runs WHERE session_id = %s", (sesi,))
        conn.execute("DELETE FROM sessions WHERE id = %s", (sesi,))


def bersihkan(conn: Koneksi) -> int:
    """Hapus fisik sesi kedaluwarsa, checkpoint yatim, dan hitungan batas yang sudah lewat."""
    with conn.transaction():
        jumlah = conn.execute("DELETE FROM sessions WHERE expires_at <= now()").rowcount
        for tabel in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
            conn.execute(f"DELETE FROM {tabel} t WHERE NOT EXISTS (SELECT FROM runs r WHERE r.id::text = t.thread_id)")  # noqa: S608
        conn.execute("DELETE FROM rate_limit WHERE jam < now() - interval '2 hours'")
    return jumlah


def _hapus_checkpoint(conn: Koneksi, pilih: str, nilai: tuple) -> None:
    for tabel in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
        conn.execute(f"DELETE FROM {tabel} WHERE thread_id IN ({pilih})", nilai)  # noqa: S608


def baca_produk(conn: Koneksi, sesi: Sesi) -> list[ProductRow]:
    """Produk dengan harga yang berlaku sekarang di toko simulasi."""
    baris = conn.execute(
        """SELECT p.*, coalesce(s.harga_awal, p.harga_awal) AS harga_awal, coalesce(s.harga_jual, p.harga_jual) AS harga_jual
           FROM products p LEFT JOIN LATERAL (
             SELECT harga_awal, harga_jual FROM sim_products
             WHERE session_id = p.session_id AND sku = p.sku ORDER BY versi DESC LIMIT 1) s ON true
           WHERE p.session_id = %s ORDER BY p.urutan""",
        (sesi.id,),
    )
    return [ProductRow(**b) for b in baris]


def baca_tarif(conn: Koneksi, sesi: Sesi) -> list[FeeRule]:
    return [
        FeeRule(**b)
        for b in conn.execute(
            "SELECT nama, tarif_bp, batas_rp FROM fee_rules WHERE session_id = %s ORDER BY urutan", (sesi.id,)
        )
    ]


def baca_toko(conn: Koneksi, sesi: Sesi) -> Toko:
    produk, tarif = baca_produk(conn, sesi), baca_tarif(conn, sesi)
    run = conn.execute(
        "SELECT id FROM runs WHERE session_id = %s AND status IN ('menunggu', 'selesai') ORDER BY created_at DESC LIMIT 1",
        (sesi.id,),
    ).fetchone()
    return Toko(
        produk=produk,
        margin=[hitung_margin(p, tarif, sesi.batas.target_margin_bp, sesi.biaya_proses) for p in produk],
        tarif=tarif,
        biaya_proses=sesi.biaya_proses,
        batas=sesi.batas,
        contoh=sesi.contoh,
        kedaluwarsa=sesi.expires_at,
        run_id=run and str(run["id"]),
    )


def _isi_tarif(conn: Koneksi, sesi: UUID, tarif) -> None:
    conn.execute("DELETE FROM fee_rules WHERE session_id = %s", (sesi,))
    conn.execute(
        """INSERT INTO fee_rules SELECT %s, x.* FROM jsonb_to_recordset(%s)
           AS x(urutan int, nama text, tarif_bp int, batas_rp bigint)""",
        (sesi, Jsonb([t.model_dump() | {"urutan": i} for i, t in enumerate(tarif)])),
    )


def simpan_biaya(conn: Koneksi, sesi: Sesi, produk: list[BiayaProduk]) -> int:
    """Simpan HPP dan biaya. Usulan yang masih menunggu ikut batal karena angkanya sudah usang."""
    with conn.transaction():
        conn.execute(
            """UPDATE products p SET hpp = x.hpp, kemasan = x.kemasan, iklan_total = x.iklan_total,
                 biaya_retur_total = x.biaya_retur_total
               FROM jsonb_to_recordset(%s)
                 AS x(sku text, hpp bigint, kemasan bigint, iklan_total bigint, biaya_retur_total bigint)
               WHERE p.session_id = %s AND p.sku = x.sku""",
            (Jsonb([p.model_dump() for p in produk]), sesi.id),
        )
        return naikkan_versi(conn, sesi.id)


def simpan_tarif(conn: Koneksi, sesi: Sesi, tarif: list[FeeRule], biaya_proses: int) -> int:
    with conn.transaction():
        _isi_tarif(conn, sesi.id, tarif)
        conn.execute("UPDATE sessions SET biaya_proses = %s WHERE id = %s", (biaya_proses, sesi.id))
        return naikkan_versi(conn, sesi.id)


def simpan_batas(conn: Koneksi, sesi: Sesi, batas: Constraints) -> None:
    conn.execute(
        "UPDATE sessions SET target_margin_bp = %s, maks_naik_bp = %s WHERE id = %s",
        (batas.target_margin_bp, batas.maks_naik_bp, sesi.id),
    )


def naikkan_versi(conn: Koneksi, sesi: UUID) -> int:
    conn.execute("UPDATE sessions SET versi = versi + 1 WHERE id = %s", (sesi,))
    return batalkan_usulan(conn, sesi)


def batalkan_usulan(conn: Koneksi, sesi: UUID) -> int:
    conn.execute("UPDATE runs SET status = 'batal' WHERE session_id = %s AND status = 'menunggu'", (sesi,))
    return conn.execute(
        "UPDATE proposals SET status = 'batal' WHERE session_id = %s AND status = 'menunggu'", (sesi,)
    ).rowcount


def _batasi(conn: Koneksi, kunci: str, batas: int, apa: str) -> None:
    jumlah = conn.execute(
        """INSERT INTO rate_limit (kunci, jam) VALUES (%s, date_trunc('hour', now()))
           ON CONFLICT (kunci, jam) DO UPDATE SET jumlah = rate_limit.jumlah + 1 RETURNING jumlah""",
        (_sidik(kunci),),
    ).fetchone()["jumlah"]
    if jumlah > batas:
        raise LewatBatas(f"Batas {batas} {apa} per jam sudah tercapai. Coba lagi di awal jam berikutnya.")


def _kunci_ip(ip: str) -> str:
    """IP disimpan sebagai sidik bergaram, bukan apa adanya."""
    return f"{os.getenv('CLEANUP_SECRET', '')}:{ip}"


def hitung_jalan(conn: Koneksi, sesi: Sesi, ip: str) -> None:
    _batasi(conn, f"sesi:{sesi.id}", BATAS_JALAN, "jalan agen")
    _batasi(conn, f"ip:{_kunci_ip(ip)}", BATAS_JALAN, "jalan agen")


def hitung_impor(conn: Koneksi, ip: str) -> None:
    """Menjaga ruang database. Longgar, karena satu jaringan bisa dipakai banyak orang."""
    _batasi(conn, f"impor:{_kunci_ip(ip)}", BATAS_IMPOR, "unggahan")
