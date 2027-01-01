import type { MarginResult, Proposal, Simulasi } from "./tipe";

export const STATUS_MARGIN: Record<MarginResult["status"], string> = {
  sehat: "Sehat",
  di_bawah_target: "Di bawah target",
  belum_bisa_dihitung: "Belum dihitung",
};

export const STATUS_USULAN: Record<Proposal["status"], string> = {
  menunggu: "Menunggu",
  disetujui: "Disetujui",
  diterapkan: "Diterapkan",
  ditolak: "Ditolak",
  batal: "Batal",
};

/** Ambangnya sama dengan konstanta AMBANG_* di api/engine/margin.py. */
export const PENYEBAB: Record<MarginResult["penyebab"][number], { nama: string; aturan: string }> = {
  hpp_tinggi: { nama: "HPP tinggi", aturan: "HPP lebih dari 60% harga jual" },
  diskon_besar: { nama: "Diskon besar", aturan: "Diskon lebih dari 15% harga awal" },
  iklan_boros: { nama: "Iklan boros", aturan: "Iklan per unit lebih dari 10% harga jual" },
  potongan_tinggi: { nama: "Potongan tinggi", aturan: "Potongan tarif lebih dari 15% harga jual" },
  harga_kurang: { nama: "Harga kurang", aturan: "Harga jual di bawah harga minimum untuk target" },
};

export const STRATEGI: Record<Simulasi["strategi"], string> = {
  kurangi_diskon: "Kurangi diskon",
  naikkan_harga_awal: "Naikkan harga awal",
};

/** Nama alat agen yang ditampilkan di jejak. */
export const ALAT: Record<string, string> = {
  pahami_target: "Memahami target",
  baca_produk: "Membaca produk",
  hitung_margin: "Menghitung margin",
  hitung_margin_produk: "Menghitung margin",
  cari_pelanggar: "Mencari produk di bawah target",
  harga_minimum: "Mencari harga minimum",
  simulasi: "Mencoba strategi",
  simpan_usulan: "Menyimpan usulan",
};
