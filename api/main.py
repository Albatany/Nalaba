"""Rute API Nalaba. Semua rute berawalan /api karena rewrite Vercel mempertahankan awalannya."""

import functools
import hmac
import json
import logging
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Annotated, Any
from uuid import UUID

import psycopg
from fastapi import BackgroundTasks, Cookie, Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse

from agent import keputusan as gerbang
from db import DatabaseBelumSiap, Koneksi, sambung
from db import toko as tabel_toko
from db import usulan as tabel_usulan
from db.toko import LewatBatas, Sesi
from schemas import (
    BiayaRequest,
    DampakTarif,
    ImportRequest,
    KeputusanRequest,
    Riwayat,
    Run,
    RunRequest,
    TarifRequest,
    TarifResponse,
    Toko,
)

# `vercel dev` juga mengisi VERCEL, jadi yang dilihat VERCEL_ENV.
LOKAL = os.getenv("VERCEL_ENV", "development") == "development"
if LOKAL:
    from dotenv import load_dotenv

    akar = Path(__file__).resolve().parent.parent
    load_dotenv(akar / ".env.local")
    load_dotenv(akar / ".env")

log = logging.getLogger("nalaba")
COOKIE = "nalaba_sesi"

app = FastAPI(
    title="Nalaba",
    version="1.0.0",
    openapi_url="/api/openapi.json",
    # Halaman ini memuat skrip dari CDN, jadi tidak ditayangkan di domain aplikasi.
    docs_url="/api/docs" if LOKAL else None,
    redoc_url=None,
    separate_input_output_schemas=False,
)


@app.middleware("http")
async def _kepala_jawaban(request: Request, lanjut):
    jawab = await lanjut(request)
    jawab.headers.setdefault("Cache-Control", "no-store")
    jawab.headers["X-Content-Type-Options"] = "nosniff"
    return jawab


@app.exception_handler(DatabaseBelumSiap)
def _database_belum_siap(_: Request, e: DatabaseBelumSiap):
    return JSONResponse({"detail": str(e)}, 503)


@app.exception_handler(psycopg.Error)
def _galat_database(_: Request, e: psycopg.Error):
    log.error("Galat database: %s", type(e).__name__)
    return JSONResponse({"detail": "Database sedang bermasalah. Coba lagi sebentar lagi."}, 503)


@app.exception_handler(LewatBatas)
def _lewat_batas(_: Request, e: LewatBatas):
    return JSONResponse({"detail": str(e)}, 429)


@app.exception_handler(gerbang.KeputusanDitolak)
def _keputusan_ditolak(_: Request, e: gerbang.KeputusanDitolak):
    return JSONResponse({"detail": str(e)}, e.status)


@app.exception_handler(RequestValidationError)
def _validasi(_: Request, e: RequestValidationError):
    letak = ".".join(str(x) for x in e.errors()[0]["loc"][1:]) or "isi permintaan"
    return JSONResponse({"detail": f"Data tidak bisa diterima pada {letak}. Periksa isiannya, lalu coba lagi."}, 422)


def koneksi() -> Iterator[Koneksi]:
    with sambung() as conn:
        yield conn


Conn = Annotated[Koneksi, Depends(koneksi)]


def sesi_boleh_kosong(conn: Conn, nalaba_sesi: Annotated[str | None, Cookie()] = None) -> Sesi | None:
    return tabel_toko.cari_sesi(conn, nalaba_sesi)


def sesi_aktif(sesi: Annotated[Sesi | None, Depends(sesi_boleh_kosong)]) -> Sesi:
    if sesi is None:
        raise HTTPException(
            401, "Belum ada data toko, atau datanya sudah terhapus karena lewat 48 jam. Unggah lagi berkasnya."
        )
    return sesi


SesiAktif = Annotated[Sesi, Depends(sesi_aktif)]


def _ip(request: Request) -> str:
    # Vercel menimpa header ini dengan alamat pengunjung, jadi isinya tidak bisa dipalsukan.
    return request.headers.get("x-forwarded-for", "").split(",")[0].strip() or request.client.host


# LangGraph dan pustaka model butuh beberapa detik untuk dimuat, sedangkan kebanyakan rute tidak memakainya.
# Karena itu keduanya diimpor saat agen dijalankan, dan dipanaskan di belakang layar sebelum itu.
def penyedia_baru() -> Any:
    from agent.penyedia import Penyedia, penyedia_bawaan

    return Penyedia(penyedia_bawaan())


def _graf(simpanan: Koneksi) -> Any:
    from langgraph.checkpoint.postgres import PostgresSaver

    from agent.graf import buat_graf

    return buat_graf(PostgresSaver(simpanan))


@functools.cache
def _panaskan_agen() -> None:
    import agent.graf  # noqa: F401
    from agent.penyedia import penyedia_bawaan

    for _, buat in penyedia_bawaan()[:1]:
        buat()


@app.get("/api/health")
def health(jawab: Response, sesudahnya: BackgroundTasks) -> dict:
    sesudahnya.add_task(_panaskan_agen)
    try:
        with sambung() as conn:
            conn.execute("SELECT 1")
    except (DatabaseBelumSiap, psycopg.Error) as e:
        jawab.status_code = 503
        return {"ok": False, "database": str(e) if isinstance(e, DatabaseBelumSiap) else "bermasalah"}
    return {"ok": True, "database": "tersambung"}


@app.post("/api/import")
def impor(
    isi: ImportRequest,
    request: Request,
    jawab: Response,
    sesudahnya: BackgroundTasks,
    conn: Conn,
    lama: Annotated[Sesi | None, Depends(sesi_boleh_kosong)],
) -> Toko:
    tabel_toko.hitung_impor(conn, _ip(request))
    sesudahnya.add_task(_panaskan_agen)
    token = tabel_toko.buat_sesi(conn, isi, lama)
    jawab.set_cookie(
        COOKIE,
        token,
        max_age=tabel_toko.UMUR_DETIK,
        path="/api",
        httponly=True,
        samesite="lax",
        # Sebagian peramban menolak Secure di http://localhost.
        secure=request.url.hostname not in ("localhost", "127.0.0.1"),
    )
    return tabel_toko.baca_toko(conn, tabel_toko.cari_sesi(conn, token))


@app.put("/api/products")
def ubah_biaya(isi: BiayaRequest, conn: Conn, sesi: SesiAktif) -> Toko:
    tabel_toko.simpan_biaya(conn, sesi, isi.produk)
    return tabel_toko.baca_toko(conn, sesi)


@app.put("/api/fees")
def ubah_tarif(isi: TarifRequest, conn: Conn, sesi: SesiAktif, nalaba_sesi: Annotated[str, Cookie()]) -> TarifResponse:
    lama = tabel_toko.baca_toko(conn, sesi)
    batal = tabel_toko.simpan_tarif(conn, sesi, isi.tarif, isi.biaya_proses)
    baru = tabel_toko.baca_toko(conn, tabel_toko.cari_sesi(conn, nalaba_sesi))
    jatuh = [
        DampakTarif(sku=p.sku, nama=p.nama, margin_bp_lama=a.margin_bp, margin_bp_baru=b.margin_bp)
        for p, a, b in zip(baru.produk, lama.margin, baru.margin, strict=True)
        if a.status == "sehat" and b.status == "di_bawah_target"
    ]
    return TarifResponse(toko=baru, jatuh=sorted(jatuh, key=lambda d: d.margin_bp_baru), usulan_batal=batal)


@app.get("/api/margins", responses={204: {"description": "Peramban ini belum punya toko"}})
def margin(
    conn: Conn,
    sesi: Annotated[Sesi | None, Depends(sesi_boleh_kosong)],
    nalaba_sesi: Annotated[str | None, Cookie()] = None,
) -> Toko:
    if sesi is None and nalaba_sesi is None:
        return Response(status_code=204)
    return tabel_toko.baca_toko(conn, sesi_aktif(sesi))


def _sse(jenis: str, data: dict) -> str:
    return f"event: {jenis}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _konfigurasi(run_id: str) -> dict:
    return {"configurable": {"thread_id": run_id}}


@app.post("/api/runs", response_class=StreamingResponse)
def jalankan_agen(
    isi: RunRequest,
    request: Request,
    conn: Conn,
    sesi: SesiAktif,
    penyedia: Annotated[Any, Depends(penyedia_baru)],
) -> StreamingResponse:
    """Jalankan agen sampai titik persetujuan. Jejaknya dikirim bertahap sebagai server-sent events."""
    tabel_toko.hitung_jalan(conn, sesi, _ip(request))
    tabel_toko.batalkan_usulan(conn, sesi.id)
    run_id = tabel_usulan.buat_run(conn, sesi.id, isi.tujuan, isi.batas or sesi.batas)

    def aliran() -> Iterator[str]:
        from agent.graf import Konteks

        with sambung() as data, sambung() as simpanan:
            konteks = Konteks(data, sesi, penyedia, isi.tujuan, isi.batas)
            try:
                for langkah in _graf(simpanan).stream(
                    {"run_id": run_id}, _konfigurasi(run_id), context=konteks, stream_mode="custom", durability="exit"
                ):
                    yield _sse("langkah", langkah)
                yield _sse("selesai", tabel_usulan.baca_run(data, sesi.id, run_id).model_dump(mode="json"))
            except Exception as e:  # noqa: BLE001
                log.error("Agen berhenti: %s", type(e).__name__, exc_info=LOKAL)
                yield _sse(
                    "galat", {"pesan": "Agen berhenti di tengah jalan. Harga tokomu tidak berubah, coba jalankan lagi."}
                )
            finally:
                tabel_usulan.tandai_gagal(data, run_id)

    return StreamingResponse(
        aliran(), media_type="text/event-stream", headers={"Cache-Control": "no-store, no-transform"}
    )


def _run_milik(conn: Koneksi, sesi: Sesi, run_id: UUID) -> Run:
    run = tabel_usulan.baca_run(conn, sesi.id, str(run_id))
    if run is None:
        raise HTTPException(404, "Jalan agen ini tidak ditemukan.")
    return run


@app.get("/api/runs/{run_id}")
def baca_run(run_id: UUID, conn: Conn, sesi: SesiAktif) -> Run:
    return _run_milik(conn, sesi, run_id)


@app.post("/api/runs/{run_id}/decision")
def putuskan(run_id: UUID, isi: KeputusanRequest, conn: Conn, sesi: SesiAktif) -> Run:
    """Kirim keputusan penjual, lalu lanjutkan agen dari titik ia berhenti."""
    from langgraph.types import Command

    from agent.graf import Konteks

    with conn.transaction():
        # Keputusan untuk jalan yang sama diproses satu per satu walau datang dari dua tab.
        conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (str(run_id),))
        run = _run_milik(conn, sesi, run_id)
        perlu = gerbang.periksa(run, isi.keputusan)
        if not perlu:
            return run
        daftar = [
            {"id": k.id, "aksi": k.aksi}
            | ({"baru": gerbang.hitung_ulang(conn, sesi, run, k)} if k.aksi == "ubah" else {})
            for k in perlu
        ]
        with sambung() as simpanan:
            _graf(simpanan).invoke(
                Command(resume=daftar), _konfigurasi(str(run_id)), context=Konteks(conn, sesi), durability="exit"
            )
        return _run_milik(conn, sesi, run_id)


@app.get("/api/history")
def riwayat(conn: Conn, sesi: SesiAktif) -> list[Riwayat]:
    return tabel_usulan.baca_riwayat(conn, sesi.id)


@app.delete("/api/session", status_code=204)
def hapus_data(jawab: Response, conn: Conn, sesi: Annotated[Sesi | None, Depends(sesi_boleh_kosong)]) -> None:
    if sesi:
        tabel_toko.hapus_sesi(conn, sesi.id)
    jawab.delete_cookie(COOKIE, path="/api")


@app.post("/api/cleanup")
def bersihkan(authorization: Annotated[str, Header()] = "") -> dict:
    rahasia = os.getenv("CLEANUP_SECRET")
    if not rahasia or not hmac.compare_digest(authorization.encode(), f"Bearer {rahasia}".encode()):
        raise HTTPException(401, "Rahasia pembersihan tidak cocok.")
    with sambung() as conn:
        return {"sesi_dihapus": tabel_toko.bersihkan(conn)}
