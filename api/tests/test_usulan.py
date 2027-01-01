"""Uji strategi harga: diskon dikurangi dulu, baru harga awal naik, selalu dalam batas penjual."""

import random
from decimal import Decimal

from engine.margin import hitung_margin, memenuhi_target
from engine.usulan import buat_usulan, simulasi
from schemas import Constraints, FeeRule
from tests.test_margin import ADMIN, ONGKIR_NAIK, produk

TARIF = [ADMIN, ONGKIR_NAIK]
BATAS = Constraints(target_margin_bp=1500, maks_naik_bp=1000)


def test_usulan_mengurangi_diskon():
    u = buat_usulan(produk(), TARIF, BATAS)
    assert u.memenuhi and u.strategi == "kurangi_diskon"
    assert (u.harga_awal_baru, u.harga_jual_baru, u.diskon_baru) == (55000, 52600, 2400)
    assert (u.margin_bp_baru, u.naik_bp) == (1503, 437)


def test_batas_kenaikan_menghalangi():
    u = buat_usulan(produk(), TARIF, Constraints(target_margin_bp=1500, maks_naik_bp=300))
    assert not u.memenuhi
    assert u.penghalang == "maks_naik"
    assert "3%" in u.alasan and "52.600" in u.alasan


def test_diskon_habis_lalu_harga_awal_naik():
    p = produk(harga_awal=51000)
    gagal = simulasi(p, TARIF, BATAS, "kurangi_diskon")
    assert not gagal.memenuhi and gagal.penghalang == "diskon_habis"
    assert (gagal.harga_jual_baru, gagal.diskon_baru) == (51000, 0)

    u = buat_usulan(p, TARIF, BATAS)
    assert u.memenuhi and u.strategi == "naikkan_harga_awal"
    assert (u.harga_awal_baru, u.harga_jual_baru, u.diskon_baru) == (52600, 52600, 0)


def test_tanpa_diskon_langsung_naikkan_harga_awal():
    p = produk(harga_awal=50400)
    assert simulasi(p, TARIF, BATAS, "kurangi_diskon").penghalang == "diskon_habis"
    assert buat_usulan(p, TARIF, BATAS).strategi == "naikkan_harga_awal"


def test_target_mustahil_dinyatakan_mustahil():
    u = buat_usulan(produk(), TARIF, Constraints(target_margin_bp=8500, maks_naik_bp=10000))
    assert not u.memenuhi
    assert u.penghalang == "tarif"
    assert "17%" in u.alasan and "85%" in u.alasan


def test_voucher_ikut_dalam_harga_usulan():
    p = produk(voucher_unit=2000)
    u = buat_usulan(p, TARIF, Constraints(target_margin_bp=1500, maks_naik_bp=2000))
    assert u.harga_jual_baru == 54600  # P minimum 52574 + voucher 2000, ke atas ke Rp100


def test_harga_usulan_sahih_untuk_data_acak():
    acak = random.Random(3)
    jumlah_berhasil = 0
    for _ in range(600):
        jual = acak.randint(8_000, 300_000)
        p = produk(
            harga_jual=jual,
            harga_awal=jual + acak.choice([0, acak.randint(0, jual // 3)]),
            unit=acak.randint(1, 400),
            pesanan=Decimal(acak.randint(1, 400)),
            voucher_unit=acak.randint(0, jual // 20),
            hpp=int(jual * acak.uniform(0.3, 0.85)),
            iklan_total=acak.randint(0, 500_000),
        )
        tarif = [ADMIN, FeeRule(nama="Ongkir", tarif_bp=900, batas_rp=acak.choice([None, 2000, 10000]))]
        batas = Constraints(target_margin_bp=acak.randint(500, 2500), maks_naik_bp=acak.randint(0, 3000))
        if hitung_margin(p, tarif, batas.target_margin_bp).status != "di_bawah_target":
            continue
        u = buat_usulan(p, tarif, batas)
        if not u.memenuhi:
            assert u.penghalang and u.alasan
            continue
        jumlah_berhasil += 1
        assert u.harga_jual_baru % 100 == 0
        assert u.harga_jual_baru > p.harga_jual
        assert u.harga_jual_baru * 10_000 <= p.harga_jual * (10_000 + batas.maks_naik_bp)
        assert u.harga_awal_baru - u.diskon_baru == u.harga_jual_baru
        assert u.diskon_baru >= 0 and u.harga_awal_baru >= p.harga_awal
        assert memenuhi_target(p, u.harga_jual_baru, tarif, batas.target_margin_bp)
        # Tidak ada kelipatan Rp100 yang lebih murah dan tetap memenuhi target.
        lebih_murah = u.harga_jual_baru - 100
        assert lebih_murah <= p.harga_jual or not memenuhi_target(p, lebih_murah, tarif, batas.target_margin_bp)
    assert jumlah_berhasil > 50
