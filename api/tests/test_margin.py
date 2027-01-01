"""Uji mesin hitung. Angka harapan berasal dari hitungan tangan di dokumen rancangan."""

import random
from decimal import Decimal
from fractions import Fraction

import pytest

from engine.margin import harga_minimum, hitung_margin, memenuhi_target
from schemas import FeeRule, ProductRow

ADMIN = FeeRule(nama="Biaya administrasi", tarif_bp=800)
ONGKIR = FeeRule(nama="Gratis ongkir", tarif_bp=600)
ONGKIR_NAIK = FeeRule(nama="Gratis ongkir", tarif_bp=900)


def produk(**ubah) -> ProductRow:
    dasar = dict(
        sku="A-1",
        nama="Produk contoh A",
        harga_awal=55000,
        harga_jual=50400,
        unit=100,
        pesanan=Decimal(100),
        hpp=30000,
        kemasan=1500,
        iklan_total=300000,
    )
    return ProductRow(**(dasar | ubah))


def rincian(hasil) -> dict[str, int]:
    return {b.nama: b.rp for b in hasil.rincian}


def test_tarif_lama():
    h = hitung_margin(produk(), [ADMIN, ONGKIR], 1500)
    assert (h.p, h.laba, h.margin_bp, h.status) == (50400, 7594, 1507, "sehat")


def test_ongkir_naik():
    h = hitung_margin(produk(), [ADMIN, ONGKIR_NAIK], 1500)
    assert (h.laba, h.margin_bp, h.status) == (6082, 1207, "di_bawah_target")


@pytest.mark.parametrize("ubah", [{"unit": 0}, {"hpp": None}, {"unit": 5, "retur_unit": 5}])
def test_belum_bisa_dihitung(ubah):
    h = hitung_margin(produk(**ubah), [ADMIN, ONGKIR], 1500)
    assert h.status == "belum_bisa_dihitung"
    assert h.margin_bp is None and h.laba is None
    assert h.penyebab == [] and h.rincian == []
    assert h.alasan


def test_voucher_melebihi_harga():
    h = hitung_margin(produk(voucher_unit=60000), [ADMIN, ONGKIR], 1500)
    assert h.status == "belum_bisa_dihitung"
    assert "oucher" in h.alasan


def test_hpp_nol_bukan_hpp_kosong():
    assert hitung_margin(produk(hpp=0), [ADMIN], 1500).status == "sehat"


def test_tarif_berbatas_rupiah():
    berbatas = FeeRule(nama="Gratis ongkir", tarif_bp=900, batas_rp=3000)
    h = hitung_margin(produk(), [ADMIN, berbatas], 1500)
    assert rincian(h)["Gratis ongkir"] == 3000


def test_status_dibandingkan_secara_eksak():
    # laba 14996 dari P 100000 tampil 15,00% setelah dibulatkan, tetapi tetap di bawah target.
    p = produk(harga_awal=100000, harga_jual=100000, hpp=85004, kemasan=0, iklan_total=0, pesanan=Decimal(0))
    h = hitung_margin(p, [], 1500)
    assert (h.p, h.laba, h.margin_bp) == (100000, 14996, 1500)
    assert h.status == "di_bawah_target"


def test_voucher_penjual_mengurangi_dasar_potongan():
    h = hitung_margin(produk(voucher_unit=400), [ADMIN], 1500)
    assert h.p == 50000
    assert rincian(h)["Biaya administrasi"] == 4000


def test_retur_mengurangi_unit_terjual():
    h = hitung_margin(produk(retur_unit=20, biaya_retur_total=40000), [], 1500)
    r = rincian(h)
    assert r["Iklan"] == 3750  # 300000 / 80
    assert r["Retur"] == 500  # 40000 / 80
    # biaya proses 1250 x 100 / 80 = 1562,5. Pembulatan ke atas dilakukan pada jumlahnya.
    assert h.laba == 50400 - (30000 + 1500 + 3750 + 500 + 1563)


def test_rincian_selalu_berjumlah_p():
    acak = random.Random(7)
    for _ in range(500):
        p = produk(
            harga_jual=acak.randint(5_000, 400_000),
            harga_awal=400_000,
            unit=acak.randint(1, 900),
            pesanan=Decimal(acak.randint(1, 9000)) / 10,
            hpp=acak.randint(0, 300_000),
            iklan_total=acak.randint(0, 2_000_000),
            biaya_retur_total=acak.randint(0, 100_000),
        )
        h = hitung_margin(p, [ADMIN, ONGKIR_NAIK, FeeRule(nama="Lain", tarif_bp=125, batas_rp=700)], 1500)
        assert sum(b.rp for b in h.rincian) + h.laba == h.p
        assert all(isinstance(b.rp, int) for b in h.rincian)


@pytest.mark.parametrize(
    ("penyebab", "ubah", "tarif"),
    [
        ("hpp_tinggi", {"hpp": 31000, "harga_jual": 50000, "harga_awal": 50000}, [ADMIN, ONGKIR_NAIK]),
        ("diskon_besar", {"harga_awal": 60000, "harga_jual": 50000}, [ADMIN, ONGKIR_NAIK]),
        ("iklan_boros", {"iklan_total": 600000}, [ADMIN, ONGKIR]),
        ("potongan_tinggi", {}, [ADMIN, ONGKIR_NAIK]),
        ("harga_kurang", {}, [ADMIN, ONGKIR_NAIK]),
    ],
)
def test_penyebab_terdeteksi(penyebab, ubah, tarif):
    h = hitung_margin(produk(**ubah), tarif, 1500)
    assert h.status == "di_bawah_target"
    assert penyebab in h.penyebab


def test_tepat_di_ambang_bukan_penyebab():
    # Aturannya "lebih dari", jadi tepat 60%, 15%, dan 10% belum dianggap penyebab.
    p = produk(harga_awal=100000, harga_jual=85000, hpp=51000, kemasan=0, iklan_total=850000)
    h = hitung_margin(p, [FeeRule(nama="Tarif", tarif_bp=1500)], 1500)
    assert h.status == "di_bawah_target"
    assert h.penyebab == ["harga_kurang"]


def test_produk_sehat_tidak_punya_penyebab():
    assert hitung_margin(produk(hpp=10000, harga_awal=90000), [ADMIN], 1500).penyebab == []


def test_harga_minimum_tanpa_batas_sama_dengan_rumus():
    acak = random.Random(11)
    for _ in range(300):
        biaya, target = acak.randint(1, 500_000), acak.randint(0, 5000)
        tarif = [FeeRule(nama=str(i), tarif_bp=acak.randint(0, 1200)) for i in range(3)]
        sisa = 10_000 - target - sum(t.tarif_bp for t in tarif)
        rumus = Fraction(biaya * 10_000, sisa)
        assert harga_minimum(biaya, tarif, target) == -(-rumus.numerator // rumus.denominator)


def test_harga_minimum_dengan_batas_rupiah():
    tarif = [ADMIN, FeeRule(nama="Ongkir", tarif_bp=900, batas_rp=3000)]
    p = harga_minimum(35750, tarif, 1500)

    def cukup(x):
        potongan = Fraction(800 * x, 10_000) + min(Fraction(900 * x, 10_000), 3000)
        return x - potongan - 35750 >= Fraction(1500 * x, 10_000)

    assert cukup(p) and not cukup(p - 1)
    assert p == 50325  # (35750 + 3000) / (1 - 0,08 - 0,15) = 50324,7


def test_mustahil_bila_potongan_dan_target_menghabiskan_harga():
    assert harga_minimum(1000, [FeeRule(nama="Tarif", tarif_bp=2000)], 8000) is None
    # Tarif berbatas rupiah berhenti tumbuh, jadi harga yang cukup tinggi tetap ada.
    berbatas = [FeeRule(nama="Tarif", tarif_bp=2000, batas_rp=500)]
    assert harga_minimum(1000, berbatas, 8000) == 7500


def test_memenuhi_target_memakai_harga_jual_bukan_p():
    p = produk(voucher_unit=400)
    assert memenuhi_target(p, 53000, [ADMIN, ONGKIR_NAIK], 1500)
    assert not memenuhi_target(p, 52900, [ADMIN, ONGKIR_NAIK], 1500)
