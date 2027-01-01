"""Uji database memakai DATABASE_URL (branch Neon `dev` atau Postgres lokal). Tanpa itu, uji ini dilewati."""

import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from agent.penyedia import Penyedia
from db import alamat_sah, sambung
from main import app, penyedia_baru

CONTOH = json.loads((Path(__file__).resolve().parents[2] / "sample-data" / "produk-contoh.json").read_text("utf-8"))


@pytest.fixture(autouse=True)
def _butuh_database(request):
    if {"klien", "klien_lain", "conn"} & set(request.fixturenames) and not alamat_sah(os.getenv("DATABASE_URL")):
        pytest.skip("DATABASE_URL belum berisi alamat Postgres")


@pytest.fixture
def conn(_butuh_database):
    with sambung() as c:
        yield c


def _klien(ip: str):
    c = TestClient(app, base_url="http://localhost", headers={"x-forwarded-for": ip})
    yield c
    c.delete("/api/session")


@pytest.fixture
def klien(_butuh_database, conn, request):
    # IP unik tiap uji supaya hitungan batas jalan tidak saling mengganggu.
    yield from _klien(f"uji-{request.node.name}-{os.getpid()}")


@pytest.fixture
def klien_lain(_butuh_database):
    yield from _klien("uji-lain")


@pytest.fixture
def toko(klien):
    jawab = klien.post("/api/import", json={"produk": CONTOH, "contoh": True})
    assert jawab.status_code == 200, jawab.text
    return jawab.json()


class ModelPatuh:
    """Model tiruan yang mengikuti alur: pahami target, simulasi dua strategi, lalu simpan."""

    def __init__(self, alasan="Diskonnya terlalu besar untuk biaya produk ini."):
        self.alasan = alasan
        self.pesan_terkirim: list[str] = []
        self.panggilan = 0

    def bind_tools(self, alat, **_):
        self.alat = {a.__name__ for a in alat}
        return self

    def _panggil(self, *daftar):
        return AIMessage(
            "", tool_calls=[{"name": n, "args": a, "id": f"c{self.panggilan}-{i}"} for i, (n, a) in enumerate(daftar)]
        )

    def invoke(self, pesan, **_):
        self.panggilan += 1
        self.pesan_terkirim.append("\n".join(str(p.content) for p in pesan))
        if "pahami_target" in self.alat:
            return self._panggil(("pahami_target", {"margin_minimal_persen": 15, "naik_maksimal_persen": 10}))
        kode = [b.split()[0].rstrip(":") for b in str(pesan[1].content).splitlines() if b.startswith("P")]
        if self.panggilan == 2:
            return self._panggil(
                *[("simulasi", {"kode": kode, "strategi": s}) for s in ("kurangi_diskon", "naikkan_harga_awal")]
            )
        return self._panggil(
            (
                "simpan_usulan",
                {
                    "usulan": [{"kode": k, "alasan": self.alasan} for k in kode],
                    "ringkasan": "Beberapa produk bisa diselamatkan dengan mengurangi diskon.",
                },
            )
        )


class ModelRusak:
    def __init__(self):
        self.panggilan = 0

    def bind_tools(self, alat, **_):
        return self

    def invoke(self, pesan, **_):
        self.panggilan += 1
        raise TimeoutError("penyedia mati")


@pytest.fixture
def pakai_model():
    """Ganti penyedia model untuk satu uji."""

    def ganti(*model):
        app.dependency_overrides[penyedia_baru] = lambda: Penyedia(list(zip(("gemini", "nvidia", "openrouter"), model)))
        return model[0]

    yield ganti
    app.dependency_overrides.clear()


def peristiwa(teks: str) -> list[tuple[str, dict]]:
    hasil = []
    for potong in teks.replace("\r\n", "\n").split("\n\n"):
        isi = dict(b.split(": ", 1) for b in potong.splitlines() if ": " in b and not b.startswith(":"))
        if "data" in isi:
            hasil.append((isi["event"], json.loads(isi["data"])))
    return hasil


def jalankan(klien, tujuan="margin 15%, naik maksimal 10%", **isi) -> tuple[dict, list[dict]]:
    jawab = klien.post("/api/runs", json={"tujuan": tujuan, **isi})
    assert jawab.status_code == 200, jawab.text
    semua = peristiwa(jawab.text)
    assert semua[-1][0] == "selesai", semua[-1]
    return semua[-1][1], [d for j, d in semua if j == "langkah"]
