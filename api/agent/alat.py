"""Meja kerja agen: data satu jalan dan alat yang boleh dipakai model.

Model melihat kode pendek seperti P1, bukan nama maupun SKU, jadi isi berkas penjual tidak pernah menjadi perintah.
`terapkan_usulan` sengaja tidak ada di sini. Alat itu hanya dijalankan kode setelah penjual memutuskan.
"""

import re
from collections.abc import Callable
from typing import Literal

from pydantic import BaseModel, Field

from engine.margin import BP, hitung_margin
from engine.teks import persen, persen_margin, rupiah
from engine.usulan import buat_usulan, penjelasan_templat
from engine.usulan import simulasi as coba_strategi
from schemas import Constraints, MarginResult, ProductRow, Proposal, Simulasi, Strategi, TanpaUsulan, Toko

BATAS_DITAMPILKAN = 40
NAMA_STRATEGI: dict[Strategi, str] = {"kurangi_diskon": "kurangi diskon", "naikkan_harga_awal": "naikkan harga awal"}

Kode = Field(description="Daftar kode produk, misalnya P1 dan P2", max_length=BATAS_DITAMPILKAN)


class baca_produk(BaseModel):  # noqa: N801
    """Baca harga, diskon, dan susunan biaya beberapa produk."""

    kode: list[str] = Kode


class hitung_margin_produk(BaseModel):  # noqa: N801
    """Hitung margin beberapa produk pada harga sekarang, beserta penyebab bila terlalu rendah."""

    kode: list[str] = Kode


class harga_minimum(BaseModel):  # noqa: N801
    """Cari harga jual paling rendah yang mencapai target untuk beberapa produk."""

    kode: list[str] = Kode


class simulasi(BaseModel):  # noqa: N801
    """Coba satu strategi harga untuk beberapa produk sekaligus dan lihat apakah targetnya tercapai."""

    kode: list[str] = Kode
    strategi: Literal["kurangi_diskon", "naikkan_harga_awal"]


class SatuUsulan(BaseModel):
    kode: str
    alasan: str = Field(description="Satu kalimat untuk penjual tentang mengapa strategi ini cocok, tanpa angka")


class simpan_usulan(BaseModel):  # noqa: N801
    """Simpan usulan untuk produk yang simulasinya memenuhi target. Panggil sekali, di akhir."""

    usulan: list[SatuUsulan]


ALAT_MODEL = [baca_produk, hitung_margin_produk, harga_minimum, simulasi, simpan_usulan]

PERINTAH = """Kamu agen penjaga margin untuk penjual Shopee. Buat usulan harga untuk semua produk di bawah target \
dengan memanggil alat.

Cara kerja:
1. Coba simulasi kurangi_diskon untuk semua produk yang masih punya diskon, dan naikkan_harga_awal untuk yang tanpa \
diskon. Panggil beberapa alat sekaligus bila bisa.
2. Bila ada yang gagal karena diskon_habis, coba naikkan_harga_awal untuk produk itu.
3. Simpan semua yang memenuhi target dengan simpan_usulan, satu kali saja. Yang gagal di semua strategi tidak disimpan.

Menulis alasan, satu kalimat per produk:
- Bahasa Indonesia sehari-hari yang sopan, seperti rekan kerja yang menjelaskan ke pemilik toko.
- Sebut penyebab yang tertulis untuk produk itu, lalu mengapa langkahnya cukup. Jangan menyebut penyebab lain.
- Jangan menulis angka, jumlah, atau urutan apa pun, termasuk dengan kata. Semua angka sudah ditampilkan aplikasi.
- Jangan berjanji penjualan akan naik.

Contoh gaya per penyebab, tulis ulang dengan kata-katamu sendiri:
- modal: "Modalnya sudah memakan sebagian besar harga jual, jadi harganya perlu naik sedikit supaya ada sisa untuk laba."
- diskon: "Diskonnya terlalu dalam untuk produk ini, dan sebagian masih bisa ditarik tanpa mengubah harga awal."
- iklan: "Belanja iklannya berat untuk produk seharga ini, jadi diskonnya perlu dipangkas untuk menutupnya."
- potongan tarif: "Potongan tarifnya memakan terlalu banyak laba, dan diskonnya masih punya ruang untuk dikurangi.\""""

# Jumlah yang ditulis dengan kata juga angka, dan bisa keliru.
ANGKA_KATA = re.compile(
    r"\d|\b(satu produk|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|pertama|kedua|ketiga|"
    r"\w+ (belas|puluh|ratus|ribu|juta))\b",
    re.IGNORECASE,
)
# Penyebab yang disebut model harus benar-benar penyebab menurut mesin hitung.
SEBUTAN: dict[str, re.Pattern] = {
    "iklan_boros": re.compile(r"iklan|promosi", re.IGNORECASE),
    "hpp_tinggi": re.compile(r"modal|hpp|biaya produksi|harga pokok", re.IGNORECASE),
    "potongan_tinggi": re.compile(r"potongan|tarif|ongkir|administrasi", re.IGNORECASE),
}

SEBAB = {
    "hpp_tinggi": "modal terlalu besar dibanding harga jual",
    "diskon_besar": "diskon besar",
    "iklan_boros": "belanja iklan besar",
    "potongan_tinggi": "potongan tarif besar",
    "harga_kurang": "harga jual di bawah minimum",
}


class Meja:
    def __init__(self, toko: Toko, batas: Constraints):
        self.batas, self.tarif, self.biaya_proses = batas, toko.tarif, toko.biaya_proses
        self.hasil = [hitung_margin(p, toko.tarif, batas.target_margin_bp, toko.biaya_proses) for p in toko.produk]
        bawah = sorted(
            ((p, h) for p, h in zip(toko.produk, self.hasil, strict=True) if h.status == "di_bawah_target"),
            key=lambda x: x[1].laba / x[1].p,
        )
        self.pelanggar: dict[str, tuple[ProductRow, MarginResult]] = {f"P{i}": x for i, x in enumerate(bawah, 1)}
        self.dicoba: dict[str, dict[Strategi, Simulasi]] = {k: {} for k in self.pelanggar}
        self.alasan: dict[str, str] = {}
        self.tersimpan = False

    # ---------- untuk model ----------

    def perkenalan(self) -> str:
        baris = [
            f"{k}: margin {persen(h.margin_bp)}, penyebab {', '.join(SEBAB[x] for x in h.penyebab)}, "
            + ("masih ada diskon" if p.harga_awal > p.harga_jual else "tanpa diskon")
            for k, (p, h) in list(self.pelanggar.items())[:BATAS_DITAMPILKAN]
        ]
        return (
            f"Target margin {persen(self.batas.target_margin_bp)}, harga boleh naik paling banyak "
            f"{persen(self.batas.maks_naik_bp)}.\nProduk di bawah target:\n" + "\n".join(baris)
        )

    def jalankan(self, nama: str, argumen: dict) -> tuple[str, str, str]:
        """Jalankan satu alat. Hasilnya: jawaban untuk model, lalu masukan dan hasil ringkas untuk jejak."""
        alat: dict[str, tuple[type[BaseModel], Callable]] = {
            "baca_produk": (baca_produk, self._baca_produk),
            "hitung_margin_produk": (hitung_margin_produk, self._hitung_margin),
            "harga_minimum": (harga_minimum, self._harga_minimum),
            "simulasi": (simulasi, self._simulasi),
            "simpan_usulan": (simpan_usulan, self._simpan_usulan),
        }
        if nama not in alat:
            return f"Alat {nama} tidak ada.", "", "Alat ini tidak tersedia"
        skema, fungsi = alat[nama]
        try:
            return fungsi(skema(**argumen))
        except ValueError:
            return "Argumennya tidak sesuai skema alat.", "", "Argumen tidak sesuai, dicoba lagi"

    def _pilih(self, kode: list[str]) -> list[str]:
        return [k for k in dict.fromkeys(kode) if k in self.pelanggar]

    def _sebut(self, kode: list[str]) -> str:
        sku = [self.pelanggar[k][0].sku for k in kode]
        return ", ".join(sku[:3]) + (f", dan {len(sku) - 3} lainnya" if len(sku) > 3 else "")

    def _tiap(self, kode: list[str], isi: Callable[[ProductRow, MarginResult], str]) -> tuple[list[str], list[str]]:
        pilihan = self._pilih(kode)
        return pilihan, [f"{k}: {isi(*self.pelanggar[k])}" for k in pilihan]

    def _baca_produk(self, a: baca_produk):
        pilihan, baris = self._tiap(
            a.kode,
            lambda p, h: (
                f"harga awal {rupiah(p.harga_awal)}, harga jual {rupiah(p.harga_jual)}, "
                + ", ".join(f"{b.nama} {persen(b.rp * BP // h.p)}" for b in h.rincian if b.rp)
            ),
        )
        return "\n".join(baris) or "Kode tidak dikenal.", self._sebut(pilihan), f"{len(pilihan)} produk dibaca"

    def _hitung_margin(self, a: hitung_margin_produk):
        pilihan, baris = self._tiap(a.kode, lambda p, h: f"margin {persen(h.margin_bp)}, laba {rupiah(h.laba)}")
        return "\n".join(baris) or "Kode tidak dikenal.", self._sebut(pilihan), f"{len(pilihan)} margin dihitung"

    def _harga_minimum(self, a: harga_minimum):
        pilihan, baris = self._tiap(
            a.kode, lambda p, h: "tidak ada harga yang cukup" if h.harga_minimum is None else rupiah(h.harga_minimum)
        )
        contoh = "; ".join(f"{self._sebut([b.split(':')[0]])} {b.split(': ', 1)[1]}" for b in baris[:2])
        return "\n".join(baris) or "Kode tidak dikenal.", self._sebut(pilihan), contoh or "Kode tidak dikenal"

    def _simulasi(self, a: simulasi):
        pilihan = self._pilih(a.kode)
        baris, gagal = [], []
        for k in pilihan:
            s = self._coba(k, a.strategi)
            if s.memenuhi:
                baris.append(f"{k}: memenuhi target")
            else:
                baris.append(f"{k}: gagal, {s.penghalang}")
                gagal.append(k)
        if len(pilihan) <= 2:
            hasil = " ".join(f"{self._sebut([k])}: {self._ceritakan(self.dicoba[k][a.strategi])}" for k in pilihan)
        else:
            hasil = f"{len(pilihan) - len(gagal)} dari {len(pilihan)} memenuhi target."
            if gagal:
                hasil += f" {self._sebut(gagal[:1])}: {self.dicoba[gagal[0]][a.strategi].alasan}"
        return (
            "\n".join(baris) or "Kode tidak dikenal.",
            f"{NAMA_STRATEGI[a.strategi]}: {self._sebut(pilihan)}",
            hasil or "Kode tidak dikenal",
        )

    @staticmethod
    def _ceritakan(s: Simulasi) -> str:
        return s.alasan or f"{rupiah(s.harga_jual_baru)}, margin {persen_margin(s.margin_bp_baru)}, memenuhi target."

    def _simpan_usulan(self, a: simpan_usulan):
        for u in a.usulan:
            if u.kode not in self.pelanggar:
                continue
            bersih, sebab = self._tanpa_angka(u.alasan), self.pelanggar[u.kode][1].penyebab
            if bersih and not any(pola.search(bersih) for x, pola in SEBUTAN.items() if x not in sebab):
                self.alasan[u.kode] = bersih
        self.tersimpan = True
        return "Tersimpan.", "", ""

    def _tanpa_angka(self, teks: str) -> str | None:
        """Tulisan model hanya dipakai bila tidak memuat angka sendiri. Kode produk diganti namanya."""
        teks = " ".join(teks.split())[:300]
        if ANGKA_KATA.search(re.sub(r"\bP\d+\b", "", teks)):
            return None
        return re.sub(r"\bP\d+\b", lambda m: self._nama(m[0]), teks) or None

    def _nama(self, kode: str) -> str:
        return self.pelanggar[kode][0].nama if kode in self.pelanggar else "produk ini"

    def _coba(self, kode: str, strategi: Strategi) -> Simulasi:
        if strategi not in self.dicoba[kode]:
            produk, _ = self.pelanggar[kode]
            self.dicoba[kode][strategi] = coba_strategi(produk, self.tarif, self.batas, strategi, self.biaya_proses)
        return self.dicoba[kode][strategi]

    # ---------- untuk kode ----------

    def susun(self) -> tuple[list[Proposal], list[TanpaUsulan]]:
        """Usulan akhir. Produk yang terlewat oleh model diselesaikan di sini, jadi hasilnya selalu lengkap."""
        usulan, tanpa = [], []
        for k, (p, h) in self.pelanggar.items():
            dicoba = [s for s in self.dicoba[k].values() if s.memenuhi]
            u = dicoba[0] if dicoba else buat_usulan(p, self.tarif, self.batas, self.biaya_proses)
            if not u.memenuhi:
                tanpa.append(
                    TanpaUsulan(
                        sku=p.sku,
                        nama=p.nama,
                        margin_bp=h.margin_bp,
                        margin_bp_terbaik=u.margin_bp_baru,
                        alasan=u.alasan,
                    )
                )
                continue
            usulan.append(
                Proposal(
                    id="",
                    sku=p.sku,
                    nama=p.nama,
                    harga_awal_lama=p.harga_awal,
                    harga_jual_lama=p.harga_jual,
                    harga_awal_baru=u.harga_awal_baru,
                    diskon_baru=u.diskon_baru,
                    harga_jual_baru=u.harga_jual_baru,
                    naik_bp=u.naik_bp,
                    margin_bp_lama=h.margin_bp,
                    margin_bp_baru=u.margin_bp_baru,
                    alasan=self.alasan.get(k) or penjelasan_templat(p, h, u),
                    status="menunggu",
                    pembanding=[self._coba(k, s) for s in NAMA_STRATEGI],
                )
            )
        return usulan, tanpa

    def ringkasan(self, usulan: int, tanpa: int) -> str:
        if not usulan and not tanpa:
            return f"Semua produk yang bisa dihitung sudah mencapai target {persen(self.batas.target_margin_bp)}."
        bisa = f"{usulan} produk bisa mencapai target dalam batasmu." if usulan else ""
        tidak = f"{tanpa} produk tidak bisa mencapai target dalam batasmu." if tanpa else ""
        return f"{bisa} {tidak}".strip()
