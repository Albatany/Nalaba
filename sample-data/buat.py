"""Buat berkas ekspor tiruan dan templat dari produk-contoh.json. Semua data sintetis.

Jalankan dari akar repositori: api/.venv/Scripts/python sample-data/buat.py
"""

import json
import random
import shutil
import sys
from datetime import datetime, timedelta
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

AKAR = Path(__file__).resolve().parent.parent
PUBLIK = AKAR / "web" / "public"
sys.path.insert(0, str(AKAR / "api"))

from engine.margin import BIAYA_PROSES, TARIF_BAWAAN, hitung_margin  # noqa: E402
from engine.usulan import buat_usulan, penjelasan_templat, simulasi  # noqa: E402
from schemas import Constraints, FeeRule, ProductRow, Proposal, TanpaUsulan  # noqa: E402

KOLOM = [
    "No. Pesanan", "Status Pesanan", "Status Pembatalan/ Pengembalian", "No. Resi", "Opsi Pengiriman",
    "Waktu Pesanan Dibuat", "Waktu Pembayaran Dilakukan", "Metode Pembayaran", "SKU Induk", "Nama Produk",
    "Nomor Referensi SKU", "Nama Variasi", "Harga Awal", "Harga Setelah Diskon", "Jumlah", "Returned quantity",
    "Total Harga Produk", "Total Diskon", "Diskon Dari Penjual", "Diskon Dari Shopee", "Jumlah Produk di Pesan",
    "Voucher Ditanggung Penjual", "Cashback Koin", "Voucher Ditanggung Shopee", "Ongkos Kirim Dibayar oleh Pembeli",
    "Total Pembayaran", "Catatan dari Pembeli", "Username (Pembeli)", "Nama Penerima", "No. Telepon",
    "Alamat Pengiriman", "Kota/Kabupaten", "Provinsi", "Waktu Pesanan Selesai",
]  # fmt: skip

# Pasangan SKU yang dibeli bersama dalam satu pesanan. Jumlahnya genap supaya pembagian pesanan tetap bulat.
PAKET = [
    ("LLN-SRH-01", "SCR-STN-03", 20),
    ("CLM-KTN-01", "SRB-MTF-02", 14),
    ("KOS-PLS-L", "PCH-KNV-01", 10),
]
JUMLAH_BATAL = 37

TEMPLAT = [
    ("SKU", "Kode unik tiap produk atau variasi. Wajib."),
    ("Nama Produk", "Nama yang mudah kamu kenali. Wajib."),
    ("Harga Awal", "Harga sebelum diskon, dalam rupiah. Wajib."),
    ("Harga Jual", "Harga setelah diskonmu, dalam rupiah. Wajib."),
    (
        "Unit Terjual",
        "Jumlah unit terjual dalam satu periode, tanpa pesanan batal. Wajib.",
    ),
    ("Jumlah Pesanan", "Jumlah pesanan yang memuat produk ini. Wajib."),
    (
        "Voucher per Unit",
        "Rata-rata voucher yang kamu tanggung untuk tiap unit. Boleh kosong.",
    ),
    ("Unit Retur", "Jumlah unit yang dikembalikan. Boleh kosong."),
    (
        "HPP",
        "Modal per unit. Boleh kosong, tetapi margin baru bisa dihitung setelah diisi.",
    ),
    ("Kemasan", "Biaya kemasan per unit. Boleh kosong."),
    (
        "Total Iklan",
        "Belanja iklan untuk produk ini dalam periode yang sama. Boleh kosong.",
    ),
    ("Total Biaya Retur", "Kerugian retur dalam periode yang sama. Boleh kosong."),
]


def titik(nilai: int) -> str:
    return f"{nilai:,}".replace(",", ".")


def sebar(unit: int, pesanan: int) -> list[int]:
    """Bagi unit ke sejumlah pesanan, tiap pesanan paling sedikit satu unit."""
    dasar, sisa = divmod(unit, pesanan)
    return [dasar + 1] * sisa + [dasar] * (pesanan - sisa)


def susun_pesanan(produk: list[dict]) -> list[list[tuple[dict, int, int]]]:
    """Tiap pesanan berisi daftar (produk, jumlah, retur) yang totalnya sama dengan produk-contoh.json."""
    menurut_sku = {p["sku"]: p for p in produk}
    bersama = {sku: n for a, b, n in PAKET for sku in (a, b)}
    antrean = {}
    for p in produk:
        paket = bersama.get(p["sku"], 0)
        antrean[p["sku"]] = sebar(p["unit"], int(p["pesanan"]) - paket // 2 + paket)
    pesanan = [
        [(menurut_sku[a], antrean[a].pop(), 0), (menurut_sku[b], antrean[b].pop(), 0)]
        for a, b, n in PAKET
        for _ in range(n)
    ]
    for sku, sisa in antrean.items():
        p = menurut_sku[sku]
        pesanan += [
            [(p, jumlah, 1 if i < p["retur_unit"] else 0)]
            for i, jumlah in enumerate(sisa)
        ]
    return pesanan


def baris_ekspor(
    nomor: str, waktu: datetime, isi: list[tuple[dict, int, int]], batal: bool, acak
) -> list[dict]:
    total = sum(p["harga_jual"] * n for p, n, _ in isi)
    voucher = sum(p["voucher_unit"] * n for p, n, _ in isi)
    pembeli = acak.randint(1, 900)
    hasil = []
    for p, jumlah, retur in isi:
        nama, _, variasi = p["nama"].partition(", ")
        potongan = (p["harga_awal"] - p["harga_jual"]) * jumlah
        hasil.append(
            dict.fromkeys(KOLOM, "")
            | {
                "No. Pesanan": nomor,
                "Status Pesanan": "Batal" if batal else "Selesai",
                "Status Pembatalan/ Pengembalian": "Permintaan Disetujui"
                if retur or batal
                else "",
                "Opsi Pengiriman": "Reguler (Cashless)",
                "Waktu Pesanan Dibuat": f"{waktu:%Y-%m-%d %H:%M}",
                "Waktu Pembayaran Dilakukan": ""
                if batal
                else f"{waktu + timedelta(minutes=6):%Y-%m-%d %H:%M}",
                "Metode Pembayaran": "ShopeePay",
                "SKU Induk": p["sku"].rsplit("-", 1)[0],
                "Nama Produk": nama,
                "Nomor Referensi SKU": p["sku"],
                "Nama Variasi": variasi,
                "Harga Awal": titik(p["harga_awal"]),
                "Harga Setelah Diskon": titik(p["harga_jual"]),
                "Jumlah": str(jumlah),
                "Returned quantity": str(retur),
                "Total Harga Produk": titik(p["harga_jual"] * jumlah),
                "Total Diskon": titik(potongan),
                "Diskon Dari Penjual": titik(potongan),
                "Diskon Dari Shopee": "0",
                "Jumlah Produk di Pesan": str(sum(n for _, n, _ in isi)),
                "Voucher Ditanggung Penjual": titik(voucher),
                "Cashback Koin": "0",
                "Voucher Ditanggung Shopee": "0",
                "Ongkos Kirim Dibayar oleh Pembeli": "0",
                "Total Pembayaran": titik(total - voucher),
                "Username (Pembeli)": f"pembeli_contoh_{pembeli:03}",
                "Nama Penerima": "Nama contoh",
                "No. Telepon": "******00",
                "Alamat Pengiriman": "Alamat contoh, data sintetis",
                "Kota/Kabupaten": "KOTA CONTOH",
                "Provinsi": "PROVINSI CONTOH",
                "Waktu Pesanan Selesai": ""
                if batal
                else f"{waktu + timedelta(days=5):%Y-%m-%d %H:%M}",
            }
        )
    return hasil


def simpan(wb: Workbook, tujuan: Path) -> None:
    wb.properties.creator = "Nalaba"
    tujuan.parent.mkdir(parents=True, exist_ok=True)
    wb.save(tujuan)


def buat_ekspor(produk: list[dict]) -> Path:
    acak = random.Random(2027)
    pesanan = [(isi, False) for isi in susun_pesanan(produk)]
    pesanan += [
        ([(acak.choice(produk), acak.randint(1, 3), 0)], True)
        for _ in range(JUMLAH_BATAL)
    ]
    acak.shuffle(pesanan)

    wb = Workbook()
    ws = wb.active
    ws.title = "orders"
    ws.append(KOLOM)
    huruf = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"
    for i, (isi, batal) in enumerate(pesanan):
        waktu = datetime(2026, 12, 1, 7) + timedelta(minutes=i * 36)
        nomor = f"{waktu:%y%m%d}" + "".join(acak.choices(huruf, k=8))
        for baris in baris_ekspor(nomor, waktu, isi, batal, acak):
            ws.append([baris[k] for k in KOLOM])
    tujuan = AKAR / "sample-data" / "ekspor-pesanan-shopee.xlsx"
    simpan(wb, tujuan)
    return tujuan


def buat_templat() -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "Produk"
    ws.append([nama for nama, _ in TEMPLAT])
    petunjuk = wb.create_sheet("Petunjuk")
    petunjuk.append(["Kolom", "Cara mengisi"])
    for baris in TEMPLAT:
        petunjuk.append(baris)
    for lembar in (ws, petunjuk):
        lembar.freeze_panes = "A2"
        for sel in lembar[1]:
            sel.font = Font(bold=True)
    for i in range(1, len(TEMPLAT) + 1):
        ws.column_dimensions[get_column_letter(i)].width = 18
    petunjuk.column_dimensions["A"].width = 20
    petunjuk.column_dimensions["B"].width = 82
    simpan(wb, PUBLIK / "templat-nalaba.xlsx")


def buat_demo(produk_mentah: list[dict]) -> dict:
    """Angka untuk Beranda dan Panduan. Semuanya dihitung mesin yang sama dengan aplikasi."""
    produk = [ProductRow(**p) for p in produk_mentah]
    batas = Constraints()

    def keadaan(tarif) -> dict:
        margin = [hitung_margin(p, tarif, batas.target_margin_bp) for p in produk]
        usulan, tanpa = [], []
        for p, m in zip(produk, margin, strict=True):
            if m.status != "di_bawah_target":
                continue
            u = buat_usulan(p, tarif, batas)
            if not u.memenuhi:
                tanpa.append(
                    TanpaUsulan(
                        sku=p.sku,
                        nama=p.nama,
                        margin_bp=m.margin_bp,
                        margin_bp_terbaik=u.margin_bp_baru,
                        alasan=u.alasan,
                    )
                )
                continue
            usulan.append(
                Proposal(
                    id=f"contoh-{p.sku}",
                    sku=p.sku,
                    nama=p.nama,
                    harga_awal_lama=p.harga_awal,
                    harga_jual_lama=p.harga_jual,
                    harga_awal_baru=u.harga_awal_baru,
                    diskon_baru=u.diskon_baru,
                    harga_jual_baru=u.harga_jual_baru,
                    naik_bp=u.naik_bp,
                    margin_bp_lama=m.margin_bp,
                    margin_bp_baru=u.margin_bp_baru,
                    alasan=penjelasan_templat(p, m, u),
                    status="menunggu",
                    pembanding=[
                        simulasi(p, tarif, batas, s)
                        for s in ("kurangi_diskon", "naikkan_harga_awal")
                    ],
                )
            )
        return {
            "tarif": [t.model_dump(mode="json") for t in tarif],
            "margin": [m.model_dump(mode="json") for m in margin],
            "usulan": [u.model_dump(mode="json") for u in usulan],
            "tanpa_usulan": [t.model_dump(mode="json") for t in tanpa],
        }

    ongkir_naik = [TARIF_BAWAAN[0], FeeRule(nama=TARIF_BAWAAN[1].nama, tarif_bp=900)]
    return {
        "produk": [p.model_dump(mode="json") for p in produk],
        "biaya_proses": BIAYA_PROSES,
        "batas": batas.model_dump(mode="json"),
        "awal": keadaan(TARIF_BAWAAN),
        "ongkir_naik": keadaan(ongkir_naik),
    }


if __name__ == "__main__":
    produk = json.loads(
        (AKAR / "sample-data" / "produk-contoh.json").read_text(encoding="utf-8")
    )
    ekspor = buat_ekspor(produk)
    shutil.copyfile(ekspor, PUBLIK / "contoh-ekspor-shopee.xlsx")
    buat_templat()
    demo = json.dumps(buat_demo(produk), ensure_ascii=False, indent=1)
    (AKAR / "web" / "lib" / "demo.json").write_text(
        demo + "\n", encoding="utf-8", newline="\n"
    )
    print("selesai:", ekspor.name, "templat-nalaba.xlsx demo.json")
