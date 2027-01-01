"""Mesin hitung margin. Fungsi murni: tanpa database, tanpa model AI, tanpa float untuk uang.

P          = harga setelah diskon penjual - voucher penjual per unit
biaya_%    = jumlah min(tarif x P, batas), dibulatkan ke atas ke rupiah
biaya_unit = HPP + kemasan + proses x pesanan/unit + iklan/unit + retur/unit, dibulatkan ke atas
laba       = P - biaya_% - biaya_unit
"""

from collections.abc import Iterable, Sequence
from fractions import Fraction

from schemas import Bagian, FeeRule, MarginResult, Penyebab, ProductRow

BP = 10_000
BIAYA_PROSES = 1250
# Tarif ilustrasi. Penjual menyesuaikannya dengan tarif tokonya sendiri.
TARIF_BAWAAN = (
    FeeRule(nama="Biaya administrasi", tarif_bp=800),
    FeeRule(nama="Gratis ongkir", tarif_bp=600),
)

# Aturan praktis penyebab margin rendah, dalam basis poin.
AMBANG_HPP = 6000
AMBANG_DISKON = 1500
AMBANG_IKLAN = 1000
AMBANG_POTONGAN = 1500


def _ke_atas(x: Fraction) -> int:
    return -(-x.numerator // x.denominator)


def _bulatkan_berurutan(bagian: Iterable[tuple[str, Fraction]]) -> list[Bagian]:
    """Bulatkan jumlah kumulatifnya, sehingga total rincian persis sama dengan total yang dibulatkan ke atas."""
    hasil, kumulatif, sudah = [], Fraction(0), 0
    for nama, nilai in bagian:
        kumulatif += nilai
        sampai = _ke_atas(kumulatif)
        hasil.append(Bagian(nama=nama, rp=sampai - sudah))
        sudah = sampai
    return hasil


def _bagian_biaya(produk: ProductRow, unit: int, biaya_proses: int) -> list[Bagian]:
    return _bulatkan_berurutan(
        [
            ("HPP", Fraction(produk.hpp)),
            ("Kemasan", Fraction(produk.kemasan)),
            ("Biaya proses pesanan", biaya_proses * Fraction(produk.pesanan) / unit),
            ("Iklan", Fraction(produk.iklan_total, unit)),
            ("Retur", Fraction(produk.biaya_retur_total, unit)),
        ]
    )


def _bagian_potongan(p: int, tarif: Sequence[FeeRule]) -> list[Bagian]:
    def nilai(t: FeeRule) -> Fraction:
        x = Fraction(t.tarif_bp * p, BP)
        return x if t.batas_rp is None else min(x, Fraction(t.batas_rp))

    return _bulatkan_berurutan((t.nama, nilai(t)) for t in tarif)


def _jumlah(bagian: list[Bagian]) -> int:
    return sum(b.rp for b in bagian)


def biaya_per_unit(produk: ProductRow, biaya_proses: int = BIAYA_PROSES) -> int:
    return _jumlah(_bagian_biaya(produk, produk.unit - produk.retur_unit, biaya_proses))


def harga_minimum(biaya_unit: int, tarif: Sequence[FeeRule], target_bp: int) -> int | None:
    """P terkecil yang mencapai target, atau None bila tidak ada harga yang cukup.

    Tanpa batas rupiah hasilnya sama dengan biaya_unit / (1 - jumlah tarif - target).
    """
    tetap = [t for t in tarif if t.batas_rp is None]
    sisa = BP - target_bp - sum(t.tarif_bp for t in tetap)
    if sisa <= 0:
        return None

    def cukup(p: int) -> bool:
        potongan = sum(t.tarif_bp * p if t.batas_rp is None else min(t.tarif_bp * p, t.batas_rp * BP) for t in tarif)
        return p * (BP - target_bp) - potongan >= biaya_unit * BP

    batas = sum(t.batas_rp for t in tarif if t.batas_rp is not None)
    bawah, atas = 0, _ke_atas(Fraction((biaya_unit + batas) * BP, sisa))
    while bawah < atas:
        tengah = (bawah + atas) // 2
        if cukup(tengah):
            atas = tengah
        else:
            bawah = tengah + 1
    return bawah


def _laba(produk: ProductRow, harga_jual: int, tarif: Sequence[FeeRule], biaya_proses: int) -> tuple[int, int]:
    p = harga_jual - produk.voucher_unit
    return p, p - _jumlah(_bagian_potongan(p, tarif)) - biaya_per_unit(produk, biaya_proses)


def margin_bp(laba: int, p: int) -> int:
    """Margin dibulatkan ke basis poin terdekat, hanya untuk ditampilkan."""
    return (2 * laba * BP + p) // (2 * p)


def nilai_pada_harga(
    produk: ProductRow, harga_jual: int, tarif: Sequence[FeeRule], biaya_proses: int = BIAYA_PROSES
) -> tuple[int, int]:
    """Laba dan margin bila produk dijual dengan harga lain."""
    p, laba = _laba(produk, harga_jual, tarif, biaya_proses)
    return laba, margin_bp(laba, p)


def memenuhi_target(
    produk: ProductRow,
    harga_jual: int,
    tarif: Sequence[FeeRule],
    target_bp: int,
    biaya_proses: int = BIAYA_PROSES,
) -> bool:
    p, laba = _laba(produk, harga_jual, tarif, biaya_proses)
    return p > 0 and laba * BP >= target_bp * p


def _alasan_belum_bisa(produk: ProductRow) -> str | None:
    if produk.unit - produk.retur_unit <= 0:
        return "Belum ada unit terjual setelah dikurangi retur."
    if produk.hpp is None:
        return "HPP belum diisi."
    if produk.harga_jual == 0:
        return "Harga jual belum ada."
    if produk.harga_jual <= produk.voucher_unit:
        return "Voucher penjual menghabiskan seluruh harga jual."
    return None


def hitung_margin(
    produk: ProductRow, tarif: Sequence[FeeRule], target_bp: int, biaya_proses: int = BIAYA_PROSES
) -> MarginResult:
    p = produk.harga_jual - produk.voucher_unit
    if alasan := _alasan_belum_bisa(produk):
        return MarginResult(
            sku=produk.sku,
            p=p,
            laba=None,
            margin_bp=None,
            penyebab=[],
            status="belum_bisa_dihitung",
            alasan=alasan,
        )

    biaya = _bagian_biaya(produk, produk.unit - produk.retur_unit, biaya_proses)
    potongan = _bagian_potongan(p, tarif)
    laba = p - _jumlah(potongan) - _jumlah(biaya)
    sehat = laba * BP >= target_bp * p
    p_min = harga_minimum(_jumlah(biaya), tarif, target_bp)
    return MarginResult(
        sku=produk.sku,
        p=p,
        laba=laba,
        margin_bp=margin_bp(laba, p),
        penyebab=[] if sehat else _penyebab(produk, _jumlah(potongan), p_min),
        status="sehat" if sehat else "di_bawah_target",
        harga_minimum=None if p_min is None else p_min + produk.voucher_unit,
        rincian=potongan + biaya,
    )


def _penyebab(produk: ProductRow, potongan: int, p_min: int | None) -> list[Penyebab]:
    jual, unit = produk.harga_jual, produk.unit - produk.retur_unit
    aturan: list[tuple[Penyebab, bool]] = [
        ("hpp_tinggi", produk.hpp * BP > AMBANG_HPP * jual),
        ("diskon_besar", (produk.harga_awal - jual) * BP > AMBANG_DISKON * produk.harga_awal),
        ("iklan_boros", produk.iklan_total * BP > AMBANG_IKLAN * jual * unit),
        ("potongan_tinggi", potongan * BP > AMBANG_POTONGAN * jual),
        ("harga_kurang", p_min is not None and jual < p_min + produk.voucher_unit),
    ]
    return [nama for nama, kena in aturan if kena]
