"""Kontrak data. Uang dalam rupiah bulat, tarif dan margin dalam basis poin (15% = 1500)."""

from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Rupiah = Annotated[int, Field(ge=0, le=10_000_000_000)]
Jumlah = Annotated[int, Field(ge=0, le=100_000_000)]
BasisPoin = Annotated[int, Field(ge=0, le=10_000)]
Teks = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
Sku = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]

StatusMargin = Literal["sehat", "di_bawah_target", "belum_bisa_dihitung"]
Penyebab = Literal["hpp_tinggi", "diskon_besar", "iklan_boros", "potongan_tinggi", "harga_kurang"]
Strategi = Literal["kurangi_diskon", "naikkan_harga_awal"]
Penghalang = Literal["tarif", "maks_naik", "diskon_habis", "diskon_masih_ada"]


class ProductRow(BaseModel):
    sku: Sku
    nama: Teks
    harga_awal: Rupiah
    harga_jual: Rupiah
    unit: Jumlah
    pesanan: Annotated[Decimal, Field(ge=0, le=100_000_000, max_digits=14, decimal_places=4)]
    voucher_unit: Rupiah = 0
    retur_unit: Jumlah = 0
    hpp: Rupiah | None = None
    kemasan: Rupiah = 0
    iklan_total: Rupiah = 0
    biaya_retur_total: Rupiah = 0


class FeeRule(BaseModel):
    nama: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    tarif_bp: BasisPoin
    batas_rp: Rupiah | None = None


class Constraints(BaseModel):
    target_margin_bp: BasisPoin = 1500
    maks_naik_bp: BasisPoin = 1000


class Bagian(BaseModel):
    """Satu potong dari harga jual, untuk menjelaskan ke mana uangnya pergi."""

    nama: str
    rp: int


class MarginResult(BaseModel):
    sku: str
    p: int
    laba: int | None
    margin_bp: int | None
    penyebab: list[Penyebab]
    status: StatusMargin
    alasan: str | None = None
    harga_minimum: int | None = None
    rincian: list[Bagian] = []


class Simulasi(BaseModel):
    """Hasil mencoba satu strategi harga pada satu produk."""

    strategi: Strategi
    harga_awal_baru: int
    diskon_baru: int
    harga_jual_baru: int
    naik_bp: int
    laba_baru: int
    margin_bp_baru: int
    memenuhi: bool
    penghalang: Penghalang | None = None
    alasan: str | None = None
