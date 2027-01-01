"""Koneksi dan migrasi Postgres. Satu koneksi per permintaan, aman untuk pooler Neon (PgBouncer mode transaksi)."""

import os
import threading
import time
from pathlib import Path

import psycopg
from langgraph.checkpoint.postgres import PostgresSaver
from psycopg.rows import dict_row

Koneksi = psycopg.Connection[dict]

SKEMA = Path(__file__).with_name("schema.sql")
KUNCI_MIGRASI = 5_027_001
BATAS_TUNGGU_MIGRASI = 30

_sudah_migrasi = False
_kunci = threading.Lock()


class DatabaseBelumSiap(Exception):
    """Pesannya aman ditampilkan: tidak memuat alamat maupun kata sandi."""


def alamat_sah(url: str | None) -> bool:
    return bool(url) and url.startswith(("postgres://", "postgresql://"))


def _buka(langsung: bool = False) -> Koneksi:
    url = os.getenv("DATABASE_URL")
    if not alamat_sah(url):
        raise DatabaseBelumSiap("DATABASE_URL belum diisi dengan alamat Postgres.")
    if langsung:
        # Alamat pooler Neon hanya berbeda akhiran "-pooler" pada nama hostnya.
        url = url.replace("-pooler.", ".", 1)
    try:
        return psycopg.connect(url, autocommit=True, row_factory=dict_row, prepare_threshold=None, connect_timeout=10)
    except psycopg.OperationalError as e:
        raise DatabaseBelumSiap("Database sedang tidak bisa dihubungi. Coba lagi sebentar lagi.") from e


def sambung() -> Koneksi:
    global _sudah_migrasi
    if not _sudah_migrasi:
        with _kunci:
            if not _sudah_migrasi:
                _migrasi()
                _sudah_migrasi = True
    return _buka()


def _migrasi() -> None:
    """Siapkan tabel, satu instans dalam satu waktu. Kuncinya lepas sendiri saat koneksi ditutup.

    Koneksinya langsung, karena kunci tingkat sesi tertinggal di pooler mode transaksi. Kuncinya dicoba berulang,
    bukan ditunggu, karena setup() membuat indeks CONCURRENTLY yang menunggu semua kueri lain selesai. Instans yang
    menunggu kunci di dalam kueri akan saling menunggu dengannya.
    """
    with _buka(langsung=True) as conn:
        for _ in range(BATAS_TUNGGU_MIGRASI * 5):
            if conn.execute("SELECT pg_try_advisory_lock(%s) AS dapat", (KUNCI_MIGRASI,)).fetchone()["dapat"]:
                break
            time.sleep(0.2)
        else:
            raise DatabaseBelumSiap("Database sedang disiapkan. Coba lagi sebentar lagi.")
        conn.execute(SKEMA.read_text("utf-8"))
        PostgresSaver(conn).setup()
