"""Strategi harga. Diskon dikurangi dulu, harga awal naik hanya bila diskon sudah nol."""

from collections.abc import Sequence

from engine.margin import BIAYA_PROSES, BP, biaya_per_unit, harga_minimum, memenuhi_target, nilai_pada_harga
from engine.teks import persen, persen_margin, rupiah
from schemas import Constraints, FeeRule, MarginResult, Penghalang, ProductRow, Simulasi, Strategi

KELIPATAN = 100


def _harga_untuk_target(produk: ProductRow, tarif: Sequence[FeeRule], target_bp: int, biaya_proses: int) -> int | None:
    """Harga jual kelipatan Rp100 terendah yang mencapai target, dihitung ulang secara eksak."""
    p_min = harga_minimum(biaya_per_unit(produk, biaya_proses), tarif, target_bp)
    if p_min is None:
        return None
    harga = -(-(p_min + produk.voucher_unit) // KELIPATAN) * KELIPATAN
    while harga <= produk.harga_jual or not memenuhi_target(produk, harga, tarif, target_bp, biaya_proses):
        harga += KELIPATAN
    return harga


def simulasi(
    produk: ProductRow,
    tarif: Sequence[FeeRule],
    batas: Constraints,
    strategi: Strategi,
    biaya_proses: int = BIAYA_PROSES,
) -> Simulasi:
    """Coba satu strategi. Bila gagal, hasilnya memuat harga terbaik dalam batas dan alasannya."""
    harga_maks = produk.harga_jual * (BP + batas.maks_naik_bp) // BP
    diskon = max(produk.harga_awal - produk.harga_jual, 0)

    def hasil(harga: int, penghalang: Penghalang | None = None, alasan: str | None = None) -> Simulasi:
        awal = max(produk.harga_awal, harga)
        laba, margin = nilai_pada_harga(produk, harga, tarif, biaya_proses)
        return Simulasi(
            strategi=strategi,
            harga_awal_baru=awal,
            diskon_baru=awal - harga,
            harga_jual_baru=harga,
            naik_bp=(2 * (harga - produk.harga_jual) * BP + produk.harga_jual) // (2 * produk.harga_jual),
            laba_baru=laba,
            margin_bp_baru=margin,
            memenuhi=penghalang is None,
            penghalang=penghalang,
            alasan=alasan,
        )

    perlu = _harga_untuk_target(produk, tarif, batas.target_margin_bp, biaya_proses)
    if perlu is None:
        jumlah = sum(t.tarif_bp for t in tarif if t.batas_rp is None)
        return hasil(
            produk.harga_jual,
            "tarif",
            f"Potongan {persen(jumlah)} ditambah target {persen(batas.target_margin_bp)} sudah menghabiskan "
            "seluruh harga jual, jadi tidak ada harga yang mencapai target.",
        )
    if perlu > harga_maks:
        naik = (2 * (perlu - produk.harga_jual) * BP + produk.harga_jual) // (2 * produk.harga_jual)
        terbaik = max(harga_maks // KELIPATAN * KELIPATAN, produk.harga_jual)
        if strategi == "kurangi_diskon":
            terbaik = min(terbaik, max(produk.harga_awal, produk.harga_jual))
        return hasil(
            terbaik,
            "maks_naik",
            f"Target butuh harga {rupiah(perlu)}, naik {persen(naik)}, "
            f"sedangkan batas kenaikanmu {persen(batas.maks_naik_bp)}.",
        )
    if strategi == "kurangi_diskon" and perlu > produk.harga_awal:
        awal = (
            "Produk ini tidak sedang didiskon" if diskon == 0 else f"Tanpa diskon, harganya {rupiah(produk.harga_awal)}"
        )
        return hasil(
            max(produk.harga_awal, produk.harga_jual),
            "diskon_habis",
            f"{awal}, sedangkan target butuh {rupiah(perlu)}.",
        )
    if strategi == "naikkan_harga_awal" and perlu <= produk.harga_awal:
        return hasil(
            perlu,
            "diskon_masih_ada",
            f"Diskon masih {rupiah(diskon)}. Kurangi diskon dulu, harga awal tidak perlu naik.",
        )
    return hasil(perlu)


def buat_usulan(
    produk: ProductRow, tarif: Sequence[FeeRule], batas: Constraints, biaya_proses: int = BIAYA_PROSES
) -> Simulasi:
    coba = simulasi(produk, tarif, batas, "kurangi_diskon", biaya_proses)
    if coba.penghalang != "diskon_habis":
        return coba
    return simulasi(produk, tarif, batas, "naikkan_harga_awal", biaya_proses)


def penjelasan_templat(produk: ProductRow, hasil: MarginResult, usulan: Simulasi) -> str:
    """Penjelasan dari kode, dipakai bila semua penyedia model gagal dan untuk data demo."""
    unit = produk.unit - produk.retur_unit
    diskon = produk.harga_awal - produk.harga_jual
    sebab = {
        "diskon_besar": lambda: f"diskonnya {persen(diskon * BP // produk.harga_awal)} dari harga awal",
        "iklan_boros": lambda: f"iklannya {rupiah(produk.iklan_total // unit)} per unit",
        "potongan_tinggi": lambda: "potongan tarifnya lebih dari 15% harga jual",
        "hpp_tinggi": lambda: f"HPP-nya {persen(produk.hpp * BP // produk.harga_jual)} dari harga jual",
    }
    utama = next((sebab[s]() for s in sebab if s in hasil.penyebab), None)
    awal = f"Margin {persen_margin(hasil.margin_bp)}" + (f", terutama karena {utama}. " if utama else ". ")
    if usulan.strategi == "kurangi_diskon":
        ubah = f"Kurangi diskon dari {rupiah(diskon)} menjadi {rupiah(usulan.diskon_baru)}"
    else:
        habis = "Diskon sudah tidak cukup, jadi n" if diskon else "N"
        ubah = f"{habis}aikkan harga awal dari {rupiah(produk.harga_awal)} menjadi {rupiah(usulan.harga_awal_baru)}"
    return f"{awal}{ubah}, sehingga margin menjadi {persen_margin(usulan.margin_bp_baru)}."
