"""Beberapa instans yang mulai bersamaan di database kosong tidak boleh saling menunggu."""

import os
from concurrent.futures import ThreadPoolExecutor

import db

SKEMA_UJI = "uji_migrasi"


def test_empat_instans_mulai_bersamaan(conn, monkeypatch):
    conn.execute(f"DROP SCHEMA IF EXISTS {SKEMA_UJI} CASCADE")
    conn.execute(f"CREATE SCHEMA {SKEMA_UJI}")
    alamat = os.environ["DATABASE_URL"]
    pemisah = "&" if "?" in alamat else "?"
    monkeypatch.setenv("DATABASE_URL", f"{alamat}{pemisah}options=-csearch_path%3D{SKEMA_UJI}")
    try:
        with ThreadPoolExecutor(4) as ex:
            for hasil in [ex.submit(db._migrasi) for _ in range(4)]:
                hasil.result(timeout=40)
        tabel = conn.execute("SELECT count(*) n FROM information_schema.tables WHERE table_schema = %s", (SKEMA_UJI,))
        assert tabel.fetchone()["n"] >= 12
        rusak = "SELECT count(*) n FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace s ON s.oid = c.relnamespace WHERE NOT i.indisvalid AND s.nspname = %s"
        assert conn.execute(rusak, (SKEMA_UJI,)).fetchone()["n"] == 0
    finally:
        conn.execute(f"DROP SCHEMA {SKEMA_UJI} CASCADE")
