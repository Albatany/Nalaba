"""Angka di Beranda dan Panduan harus selalu sama dengan hasil mesin hitung."""

import importlib.util
import json
from pathlib import Path

AKAR = Path(__file__).resolve().parents[2]


def test_demo_json_sama_dengan_mesin_hitung():
    spek = importlib.util.spec_from_file_location("buat", AKAR / "sample-data" / "buat.py")
    buat = importlib.util.module_from_spec(spek)
    spek.loader.exec_module(buat)
    produk = json.loads((AKAR / "sample-data" / "produk-contoh.json").read_text(encoding="utf-8"))
    tersimpan = json.loads((AKAR / "web" / "lib" / "demo.json").read_text(encoding="utf-8"))
    assert buat.buat_demo(produk) == tersimpan, "Jalankan ulang sample-data/buat.py"
