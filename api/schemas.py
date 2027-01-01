"""Kontrak data. Uang dalam rupiah bulat, tarif dan margin dalam basis poin (15% = 1500)."""

import re
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, StringConstraints, model_validator


def _tanpa_kendali(nilai):
    """Karakter kendali tidak bisa disimpan Postgres dan tidak pernah bermakna di nama atau kode produk."""
    return re.sub(r"[\x00-\x1f\x7f]+", " ", nilai) if isinstance(nilai, str) else nilai


Bersih = BeforeValidator(_tanpa_kendali)

Rupiah = Annotated[int, Field(ge=0, le=10_000_000_000)]
Jumlah = Annotated[int, Field(ge=0, le=100_000_000)]
BasisPoin = Annotated[int, Field(ge=0, le=10_000)]
Teks = Annotated[str, Bersih, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
Sku = Annotated[str, Bersih, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]

StatusMargin = Literal["sehat", "di_bawah_target", "belum_bisa_dihitung"]
Penyebab = Literal["hpp_tinggi", "diskon_besar", "iklan_boros", "potongan_tinggi", "harga_kurang"]
Strategi = Literal["kurangi_diskon", "naikkan_harga_awal"]
StatusUsulan = Literal["menunggu", "disetujui", "ditolak", "diterapkan", "batal"]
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
    nama: Annotated[str, Bersih, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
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


def _sku_unik(daftar: list) -> list:
    if len({x.sku for x in daftar}) != len(daftar):
        raise ValueError("SKU tidak boleh berulang")
    return daftar


class ImportRequest(BaseModel):
    produk: Annotated[list[ProductRow], Field(min_length=1, max_length=500), AfterValidator(_sku_unik)]
    batas: Constraints = Constraints()
    contoh: bool = False


class BiayaProduk(BaseModel):
    sku: Sku
    hpp: Rupiah | None
    kemasan: Rupiah = 0
    iklan_total: Rupiah = 0
    biaya_retur_total: Rupiah = 0


class BiayaRequest(BaseModel):
    produk: Annotated[list[BiayaProduk], Field(min_length=1, max_length=500), AfterValidator(_sku_unik)]


class TarifRequest(BaseModel):
    tarif: Annotated[list[FeeRule], Field(max_length=10)]
    biaya_proses: Rupiah


class Toko(BaseModel):
    """Keadaan toko simulasi beserta hasil hitungnya. Urutan margin sama dengan urutan produk."""

    produk: list[ProductRow]
    margin: list[MarginResult]
    tarif: list[FeeRule]
    biaya_proses: int
    batas: Constraints
    contoh: bool
    kedaluwarsa: datetime
    run_id: str | None = None


class DampakTarif(BaseModel):
    """Produk yang jatuh di bawah target karena tarif berubah."""

    sku: str
    nama: str
    margin_bp_lama: int
    margin_bp_baru: int


class TarifResponse(BaseModel):
    toko: Toko
    jatuh: list[DampakTarif]
    usulan_batal: int


class Langkah(BaseModel):
    """Satu panggilan alat oleh agen."""

    alat: str
    masukan: str
    hasil: str
    durasi_ms: int


class Proposal(BaseModel):
    id: str
    sku: str
    nama: str
    harga_awal_lama: int
    harga_jual_lama: int
    harga_awal_baru: int
    diskon_baru: int
    harga_jual_baru: int
    naik_bp: int
    margin_bp_lama: int
    margin_bp_baru: int
    alasan: str
    status: StatusUsulan
    pembanding: list[Simulasi] = []


class TanpaUsulan(BaseModel):
    """Produk di bawah target yang tidak bisa diselamatkan dalam batas penjual."""

    sku: str
    nama: str
    margin_bp: int
    margin_bp_terbaik: int
    alasan: str


class RunRequest(BaseModel):
    """Target boleh berupa kalimat, angka, atau keduanya. Angka selalu menang."""

    tujuan: Annotated[str, Bersih, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    batas: Constraints | None = None


class Run(BaseModel):
    id: str
    status: Literal["berjalan", "menunggu", "selesai", "batal", "gagal"]
    tujuan: str
    batas: Constraints
    penjelasan_oleh: Literal["gemini", "nvidia", "openrouter", "templat"]
    ringkasan: str
    jejak: list[Langkah]
    usulan: list[Proposal]
    tanpa_usulan: list[TanpaUsulan]


class Keputusan(BaseModel):
    id: str
    aksi: Literal["setujui", "ubah", "tolak"]
    harga_jual_baru: Rupiah | None = None

    @model_validator(mode="after")
    def _harga_wajib_bila_diubah(self):
        if (self.aksi == "ubah") != (self.harga_jual_baru is not None):
            raise ValueError("harga_jual_baru diisi hanya untuk aksi ubah")
        return self


class KeputusanRequest(BaseModel):
    keputusan: Annotated[list[Keputusan], Field(min_length=1, max_length=500)]


class Riwayat(BaseModel):
    id: int
    waktu: datetime
    sku: str
    nama: str
    status: StatusUsulan
    harga_awal_lama: int
    harga_jual_lama: int
    harga_awal_baru: int
    harga_jual_baru: int
    margin_bp_lama: int
    margin_bp_baru: int
