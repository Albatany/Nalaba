"""Menjalankan keputusan penjual. Diperiksa sebelum graf dilanjutkan, karena simpul graf tidak boleh gagal di tengah."""

from db import Koneksi
from db.toko import Sesi, baca_produk, baca_tarif
from db.usulan import BelumDisetujui, ganti_harga, setujui, terapkan_usulan, tolak
from engine.margin import BP, margin_bp, memenuhi_target, nilai_pada_harga
from engine.teks import persen, persen_margin, rupiah
from schemas import Keputusan, Proposal, Run


class KeputusanDitolak(Exception):
    def __init__(self, status: int, pesan: str):
        super().__init__(pesan)
        self.status = status


def periksa(run: Run, daftar: list[Keputusan]) -> list[Keputusan]:
    """Kembalikan keputusan yang masih perlu dijalankan. Mengulang keputusan yang sama bukan kesalahan."""
    usulan = {u.id: u for u in run.usulan}
    perlu = []
    for k in daftar:
        u = usulan.get(k.id)
        if u is None:
            raise KeputusanDitolak(404, "Usulan ini tidak ditemukan.")
        if u.status == "menunggu":
            perlu.append(k)
        elif u.status == "batal":
            raise KeputusanDitolak(
                409,
                "Usulan ini sudah batal, karena datanya berubah atau ada usulan yang lebih baru. "
                "Muat ulang halaman, lalu jalankan agen lagi bila perlu.",
            )
        elif not _sama(k, u):
            raise KeputusanDitolak(409, f"Usulan ini sudah {u.status}.")
    return perlu


def _sama(k: Keputusan, u: Proposal) -> bool:
    if k.aksi == "tolak":
        return u.status == "ditolak"
    return u.status in ("disetujui", "diterapkan") and k.harga_jual_baru in (None, u.harga_jual_baru)


def hitung_ulang(conn: Koneksi, sesi: Sesi, run: Run, k: Keputusan) -> dict:
    """Hitung ulang usulan dengan harga pilihan penjual, tetap dalam batas kenaikan yang ia tetapkan."""
    u = next(u for u in run.usulan if u.id == k.id)
    produk = next(p for p in baca_produk(conn, sesi) if p.sku == u.sku)
    harga, tarif = k.harga_jual_baru, baca_tarif(conn, sesi)
    paling_tinggi = produk.harga_jual * (BP + run.batas.maks_naik_bp) // BP
    if harga > paling_tinggi:
        raise KeputusanDitolak(
            422,
            f"Harga paling tinggi {rupiah(paling_tinggi)} sesuai batas kenaikanmu {persen(run.batas.maks_naik_bp)}.",
        )
    if harga <= produk.voucher_unit:
        raise KeputusanDitolak(422, f"Harga harus lebih besar dari voucher penjual {rupiah(produk.voucher_unit)}.")

    _, margin = nilai_pada_harga(produk, harga, tarif, sesi.biaya_proses)
    target = run.batas.target_margin_bp
    cukup = memenuhi_target(produk, harga, tarif, target, sesi.biaya_proses)
    awal = max(produk.harga_awal, harga)
    return {
        "harga_awal_baru": awal,
        "diskon_baru": awal - harga,
        "harga_jual_baru": harga,
        "naik_bp": margin_bp(harga - produk.harga_jual, produk.harga_jual),
        "margin_bp_baru": margin,
        "alasan": f"Harga ini pilihanmu. Marginnya {persen_margin(margin)}, "
        + ("sudah mencapai" if cukup else "masih di bawah")
        + f" target {persen(target)}.",
    }


def jalankan(conn: Koneksi, sesi: Sesi, keputusan: dict) -> None:
    """Jalankan satu keputusan yang sudah diperiksa. Yang sudah diputuskan di tab lain dilewati."""
    usulan_id = keputusan["id"]
    with conn.transaction():
        if keputusan["aksi"] == "tolak":
            tolak(conn, sesi.id, usulan_id)
            return
        if baru := keputusan.get("baru"):
            ganti_harga(conn, sesi.id, usulan_id, baru)
        setujui(conn, sesi.id, usulan_id)
        try:
            terapkan_usulan(conn, sesi.id, usulan_id)
        except BelumDisetujui:
            return
