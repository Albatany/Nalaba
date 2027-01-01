"""Sesi: terpisah antarpenjual, kedaluwarsa dalam 48 jam, dan terhapus sampai bersih."""

import os

import pytest

from db.toko import cari_sesi
from tests.conftest import CONTOH, ModelPatuh, jalankan


def test_health(klien):
    assert klien.get("/api/health").json() == {"ok": True, "database": "tersambung"}


def test_impor_membuat_sesi_dengan_cookie_tertutup(klien):
    jawab = klien.post("/api/import", json={"produk": CONTOH})
    cookie = jawab.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "max-age=172800" in cookie
    assert "secure" not in cookie  # http://localhost, sebagian peramban menolak Secure di sini


def test_cookie_secure_kecuali_di_localhost(klien, monkeypatch):
    def cookie(host):
        return klien.post("/api/import", json={"produk": CONTOH}, headers={"host": host}).headers["set-cookie"].lower()

    assert "secure" in cookie("nalaba.vercel.app")
    # `vercel dev` mengisi VERCEL juga, padahal alamatnya http://localhost.
    monkeypatch.setenv("VERCEL", "1")
    assert "secure" not in cookie("localhost:3000")


def test_margin_sesudah_impor_sama_dengan_mesin_hitung(toko):
    tas = next(m for m in toko["margin"] if m["sku"] == "TAS-KNV-01")
    assert (tas["laba"], tas["margin_bp"]) == (7594, 1507)
    assert [p["sku"] for p in toko["produk"]] == [p["sku"] for p in CONTOH]
    assert sum(m["status"] == "di_bawah_target" for m in toko["margin"]) == 5


def test_tanpa_sesi_ditolak(klien):
    jawab = klien.get("/api/history")
    assert jawab.status_code == 401 and "48 jam" in jawab.json()["detail"]


def test_pengunjung_baru_bukan_galat_tetapi_cookie_usang_dijelaskan(klien):
    assert klien.get("/api/margins").status_code == 204
    klien.cookies.set("nalaba_sesi", "token-yang-sudah-dihapus")
    jawab = klien.get("/api/margins")
    assert jawab.status_code == 401 and "48 jam" in jawab.json()["detail"]


def test_sesi_a_tidak_bisa_membaca_sesi_b(klien, klien_lain, toko, pakai_model):
    pakai_model(ModelPatuh())
    run, _ = jalankan(klien)
    klien_lain.post("/api/import", json={"produk": CONTOH[:1]})
    assert klien_lain.get(f"/api/runs/{run['id']}").status_code == 404
    keputusan = {"keputusan": [{"id": run["usulan"][0]["id"], "aksi": "setujui"}]}
    assert klien_lain.post(f"/api/runs/{run['id']}/decision", json=keputusan).status_code == 404
    assert len(klien_lain.get("/api/margins").json()["produk"]) == 1
    assert klien.get(f"/api/runs/{run['id']}").json()["usulan"][0]["status"] == "menunggu"


def test_sesi_kedaluwarsa_ditolak(klien, toko, conn):
    conn.execute(
        "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE contoh AND id = %s", (_id(conn, klien),)
    )
    assert klien.get("/api/margins").status_code == 401
    assert klien.post("/api/runs", json={"tujuan": "margin 15%"}).status_code == 401


def _id(conn, klien):
    # Database uji dipakai bersama satu tim, jadi sesi terbaru belum tentu milik uji ini.
    return cari_sesi(conn, klien.cookies["nalaba_sesi"]).id


def _jumlah(conn, sesi):
    tabel = ("products", "sim_products", "fee_rules", "runs", "proposals", "action_log")
    return {
        t: conn.execute(f"SELECT count(*) n FROM {t} WHERE session_id = %s", (sesi,)).fetchone()["n"] for t in tabel
    }


def test_hapus_data_membersihkan_semua_termasuk_checkpoint(klien, toko, conn, pakai_model):
    pakai_model(ModelPatuh())
    run, _ = jalankan(klien)
    klien.post(
        f"/api/runs/{run['id']}/decision", json={"keputusan": [{"id": run["usulan"][0]["id"], "aksi": "setujui"}]}
    )
    sesi = _id(conn, klien)
    assert all(_jumlah(conn, sesi).values())
    cek = "SELECT count(*) n FROM checkpoints WHERE thread_id = %s"
    assert conn.execute(cek, (run["id"],)).fetchone()["n"] > 0

    assert klien.delete("/api/session").status_code == 204
    assert not any(_jumlah(conn, sesi).values())
    assert conn.execute(cek, (run["id"],)).fetchone()["n"] == 0
    assert klien.get("/api/margins").status_code == 204


def test_impor_baru_menghapus_sesi_lama(klien, toko, conn):
    lama = _id(conn, klien)
    klien.post("/api/import", json={"produk": CONTOH[:2]})
    assert conn.execute("SELECT count(*) n FROM sessions WHERE id = %s", (lama,)).fetchone()["n"] == 0


def test_cleanup_butuh_rahasia_dan_hanya_menghapus_yang_kedaluwarsa(klien, klien_lain, toko, conn, monkeypatch):
    monkeypatch.setenv("CLEANUP_SECRET", "rahasia-uji")
    usang = _id(conn, klien)
    klien_lain.post("/api/import", json={"produk": CONTOH[:1]})
    conn.execute("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE id = %s", (usang,))

    assert klien.post("/api/cleanup").status_code == 401
    assert klien.post("/api/cleanup", headers={"Authorization": "Bearer salah"}).status_code == 401
    jawab = klien.post("/api/cleanup", headers={"Authorization": "Bearer rahasia-uji"})
    assert jawab.status_code == 200 and jawab.json()["sesi_dihapus"] >= 1
    assert conn.execute("SELECT count(*) n FROM sessions WHERE id = %s", (usang,)).fetchone()["n"] == 0
    assert klien_lain.get("/api/margins").status_code == 200


def test_cleanup_ditutup_bila_rahasia_kosong(klien, monkeypatch):
    monkeypatch.setenv("CLEANUP_SECRET", "")
    assert klien.post("/api/cleanup", headers={"Authorization": "Bearer "}).status_code == 401


def test_batas_500_sku(klien):
    banyak = [{**CONTOH[0], "sku": f"S{i}"} for i in range(501)]
    assert klien.post("/api/import", json={"produk": banyak}).status_code == 422
    assert klien.post("/api/import", json={"produk": banyak[:500]}).status_code == 200


def test_sku_ganda_dan_karakter_kendali(klien):
    assert klien.post("/api/import", json={"produk": [CONTOH[0], CONTOH[0]]}).status_code == 422
    jawab = klien.post("/api/import", json={"produk": [{**CONTOH[0], "nama": "Tas\u0000kanvas"}]})
    assert jawab.json()["produk"][0]["nama"] == "Tas kanvas"


def test_batas_10_jalan_per_jam(klien, toko, pakai_model):
    pakai_model(ModelPatuh())
    for _ in range(10):
        jalankan(klien)
    jawab = klien.post("/api/runs", json={"tujuan": "margin 15%"})
    assert jawab.status_code == 429 and "10" in jawab.json()["detail"]


def test_database_tidak_siap_dijelaskan(klien, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "connection string branch dev")
    jawab = klien.get("/api/health")
    assert jawab.status_code == 503 and jawab.json()["ok"] is False
    assert "DATABASE_URL" in klien.get("/api/margins").json()["detail"]


@pytest.mark.skipif(not os.getenv("DATABASE_URL"), reason="tanpa database")
def test_galat_validasi_berbahasa_indonesia(klien):
    detail = klien.post("/api/import", json={"produk": [{**CONTOH[0], "harga_jual": -5}]}).json()["detail"]
    assert isinstance(detail, str) and "harga_jual" in detail


def test_impor_dibatasi_per_ip(klien, monkeypatch):
    monkeypatch.setattr("db.toko.BATAS_IMPOR", 2)
    kirim = [klien.post("/api/import", json={"produk": CONTOH[:1]}) for _ in range(3)]
    assert [j.status_code for j in kirim] == [200, 200, 429]
    assert "2 unggahan per jam" in kirim[-1].json()["detail"]


def test_isi_bukan_json_ditolak(klien):
    """Formulir dari situs lain hanya bisa mengirim teks biasa, jadi tidak boleh diterima sebagai JSON."""
    isi = '{"produk": [{"sku": "A", "nama": "A", "harga_awal": 1, "harga_jual": 1, "unit": 1, "pesanan": 1}]}'
    jawab = klien.post("/api/import", content=isi, headers={"content-type": "text/plain"})
    assert jawab.status_code == 422 and "set-cookie" not in jawab.headers
