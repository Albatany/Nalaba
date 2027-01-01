"""Jalan agen dan usulannya. `terapkan_usulan` adalah satu-satunya jalan untuk mengubah harga di toko simulasi."""

from uuid import UUID

from psycopg.types.json import Jsonb

from db import Koneksi
from db.toko import batalkan_usulan
from schemas import Constraints, Langkah, Proposal, Riwayat, Run, TanpaUsulan

KOLOM_USULAN = (
    "sku, nama, harga_awal_lama, harga_jual_lama, harga_awal_baru, diskon_baru, harga_jual_baru, naik_bp, "
    "margin_bp_lama, margin_bp_baru, alasan, pembanding"
)


class BelumDisetujui(Exception):
    """Usulan belum disetujui penjual, sudah diterapkan, atau dihitung dari data yang sudah berubah."""


def buat_run(conn: Koneksi, sesi: UUID, tujuan: str, batas: Constraints) -> str:
    return str(
        conn.execute(
            "INSERT INTO runs (session_id, tujuan, target_margin_bp, maks_naik_bp) VALUES (%s, %s, %s, %s) RETURNING id",
            (sesi, tujuan, batas.target_margin_bp, batas.maks_naik_bp),
        ).fetchone()["id"]
    )


def simpan_batas_run(conn: Koneksi, run_id: str, batas: Constraints) -> None:
    conn.execute(
        "UPDATE runs SET target_margin_bp = %s, maks_naik_bp = %s WHERE id = %s",
        (batas.target_margin_bp, batas.maks_naik_bp, run_id),
    )


def simpan_hasil(
    conn: Koneksi,
    sesi: UUID,
    run_id: str,
    usulan: list[Proposal],
    tanpa: list[TanpaUsulan],
    jejak: list[Langkah],
    ringkasan: str,
    oleh: str,
) -> None:
    with conn.transaction():
        # Dua tab bisa menjalankan agen bersamaan. Yang selesai belakangan menggantikan usulan sebelumnya.
        conn.execute("SELECT 1 FROM sessions WHERE id = %s FOR UPDATE", (sesi,))
        batalkan_usulan(conn, sesi)
        conn.execute(
            f"""INSERT INTO proposals (run_id, session_id, versi, urutan, {KOLOM_USULAN})
                SELECT %s, s.id, s.versi, x.* FROM sessions s, jsonb_to_recordset(%s) AS x(
                  urutan int, sku text, nama text, harga_awal_lama bigint, harga_jual_lama bigint, harga_awal_baru bigint,
                  diskon_baru bigint, harga_jual_baru bigint, naik_bp int, margin_bp_lama int, margin_bp_baru int,
                  alasan text, pembanding jsonb)
                WHERE s.id = %s""",  # noqa: S608
            (run_id, Jsonb([u.model_dump(mode="json") | {"urutan": i} for i, u in enumerate(usulan)]), sesi),
        )
        conn.execute(
            """UPDATE runs SET status = %s, ringkasan = %s, penjelasan_oleh = %s, jejak = %s, tanpa_usulan = %s
               WHERE id = %s""",
            (
                "menunggu" if usulan else "selesai",
                ringkasan,
                oleh,
                Jsonb([j.model_dump() for j in jejak]),
                Jsonb([t.model_dump() for t in tanpa]),
                run_id,
            ),
        )


def tandai_gagal(conn: Koneksi, run_id: str) -> None:
    conn.execute("UPDATE runs SET status = 'gagal' WHERE id = %s AND status = 'berjalan'", (run_id,))


def baca_run(conn: Koneksi, sesi: UUID, run_id: str) -> Run | None:
    r = conn.execute("SELECT * FROM runs WHERE id = %s AND session_id = %s", (run_id, sesi)).fetchone()
    if r is None:
        return None
    usulan = conn.execute("SELECT * FROM proposals WHERE run_id = %s ORDER BY urutan", (run_id,))
    return Run(
        **{k: r[k] for k in ("status", "tujuan", "penjelasan_oleh", "ringkasan", "jejak", "tanpa_usulan")},
        id=str(r["id"]),
        batas=Constraints(target_margin_bp=r["target_margin_bp"], maks_naik_bp=r["maks_naik_bp"]),
        usulan=[Proposal(**(u | {"id": str(u["id"])})) for u in usulan],
    )


def setujui(conn: Koneksi, sesi: UUID, usulan_id: str) -> None:
    conn.execute(
        "UPDATE proposals SET status = 'disetujui' WHERE id = %s AND session_id = %s AND status = 'menunggu'",
        (usulan_id, sesi),
    )


def ganti_harga(conn: Koneksi, sesi: UUID, usulan_id: str, baru: dict) -> None:
    """Ganti angka usulan dengan hasil hitung ulang dari harga pilihan penjual."""
    conn.execute(
        """UPDATE proposals SET harga_awal_baru = %(harga_awal_baru)s, diskon_baru = %(diskon_baru)s,
             harga_jual_baru = %(harga_jual_baru)s, naik_bp = %(naik_bp)s, margin_bp_baru = %(margin_bp_baru)s,
             alasan = %(alasan)s, pembanding = '[]'
           WHERE id = %(id)s AND session_id = %(sesi)s AND status = 'menunggu'""",
        baru | {"id": usulan_id, "sesi": sesi},
    )


def tolak(conn: Koneksi, sesi: UUID, usulan_id: str) -> None:
    with conn.transaction():
        u = conn.execute(
            "UPDATE proposals SET status = 'ditolak' WHERE id = %s AND session_id = %s AND status = 'menunggu' RETURNING *",
            (usulan_id, sesi),
        ).fetchone()
        if u:
            _catat(conn, u)


def terapkan_usulan(conn: Koneksi, sesi: UUID, usulan_id: str) -> None:
    """Terapkan satu usulan yang sudah disetujui, tepat sekali, dan hanya bila datanya belum berubah."""
    with conn.transaction():
        u = conn.execute(
            """UPDATE proposals p SET status = 'diterapkan' FROM sessions s
               WHERE p.id = %s AND p.session_id = %s AND p.status = 'disetujui'
                 AND s.id = p.session_id AND s.versi = p.versi AND s.expires_at > now()
               RETURNING p.*""",
            (usulan_id, sesi),
        ).fetchone()
        if u is None:
            raise BelumDisetujui(usulan_id)
        conn.execute(
            """INSERT INTO sim_products (session_id, sku, versi, harga_awal, harga_jual, proposal_id)
               SELECT %(session_id)s, %(sku)s, coalesce(max(versi), 0) + 1, %(harga_awal_baru)s, %(harga_jual_baru)s, %(id)s
               FROM sim_products WHERE session_id = %(session_id)s AND sku = %(sku)s""",
            u,
        )
        _catat(conn, u)


def _catat(conn: Koneksi, u: dict) -> None:
    conn.execute(
        """INSERT INTO action_log (session_id, sku, nama, status, harga_awal_lama, harga_jual_lama, harga_awal_baru,
             harga_jual_baru, margin_bp_lama, margin_bp_baru)
           VALUES (%(session_id)s, %(sku)s, %(nama)s, %(status)s, %(harga_awal_lama)s, %(harga_jual_lama)s,
             %(harga_awal_baru)s, %(harga_jual_baru)s, %(margin_bp_lama)s, %(margin_bp_baru)s)""",
        u,
    )


def selesaikan_run(conn: Koneksi, run_id: str) -> bool:
    """Tandai selesai bila semua usulannya sudah diputuskan."""
    return bool(
        conn.execute(
            """UPDATE runs SET status = 'selesai' WHERE id = %s AND status = 'menunggu'
               AND NOT EXISTS (SELECT FROM proposals WHERE run_id = runs.id AND status = 'menunggu')""",
            (run_id,),
        ).rowcount
    )


def baca_riwayat(conn: Koneksi, sesi: UUID) -> list[Riwayat]:
    return [
        Riwayat(**b)
        for b in conn.execute("SELECT * FROM action_log WHERE session_id = %s ORDER BY id DESC LIMIT 500", (sesi,))
    ]
