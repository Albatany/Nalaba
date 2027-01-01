import type { Metadata } from "next";
import { Halaman } from "@/components/kerangka/halaman";
import { Hangatkan } from "@/components/kerangka/hangatkan";
import { DemoPanduan } from "@/components/panduan/demo";
import demo from "@/lib/demo.json";
import { angka, margin, persen, rupiah } from "@/lib/format";

export const metadata: Metadata = {
  title: "Panduan",
  description:
    "Lihat Nalaba bekerja dari unggah ekspor Shopee, mengisi HPP, membaca margin, memberi target ke agen, sampai menyetujui harga baru.",
  alternates: { canonical: "/panduan" },
};

const MASALAH = [
  [
    "Judul kolom berkasku tidak dikenali",
    "Nalaba menampilkan daftar kolom supaya kamu bisa mencocokkannya sendiri. Bila terlalu banyak yang berbeda, unduh templat isian di langkah Unggah.",
  ],
  [
    "Ada produk berstatus Belum dihitung",
    "HPP-nya masih kosong, belum ada unit yang terjual, atau vouchermu lebih besar dari harga jualnya. Alasannya tertulis di baris produk itu.",
  ],
  [
    "Agen bilang target tidak bisa dicapai",
    "Harga yang dibutuhkan melewati batas kenaikan yang kamu tetapkan. Turunkan target margin, naikkan batasnya, atau kurangi biaya produk itu.",
  ],
  [
    "Dataku tiba-tiba hilang",
    "Data terhapus sendiri setelah 48 jam, atau saat cookie peramban dihapus. Unggah berkasnya sekali lagi untuk melanjutkan.",
  ],
];

export default function Panduan() {
  return (
    <Halaman ringkas>
      <Hangatkan />
      <div className="wadah flex flex-col gap-10 pt-10 pb-20 md:pt-14 md:pb-28">
        <div className="max-w-3xl">
          <h1 className="text-bagian">Lihat Nalaba bekerja</h1>
          <p className="mt-4 text-lg text-muted">
            Demo ini memakai komponen yang sama dengan aplikasinya, tetapi datanya contoh dan tidak ada yang dikirim ke mana pun.
          </p>
        </div>
        <DemoPanduan />
      </div>
      <CaraMenghitung />
      <section className="wadah grid gap-x-16 gap-y-8 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <h2 className="text-bagian">Kalau ada yang tidak sesuai</h2>
        <dl className="border-t border-garis">
          {MASALAH.map(([judul, teks]) => (
            <div key={judul} className="border-b border-garis py-6">
              <dt className="text-lg font-bold">{judul}</dt>
              <dd className="mt-1 max-w-[64ch] text-muted">{teks}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Halaman>
  );
}

/** Satu contoh hitungan lengkap, supaya angkanya bisa diperiksa dengan kalkulator. */
function CaraMenghitung() {
  const produk = demo.produk[0];
  const hasil = demo.awal.margin[0];
  const tarif = demo.awal.tarif;
  return (
    <section className="bg-cream py-20 md:py-28">
      <div className="wadah grid gap-x-16 gap-y-10 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 className="text-bagian">Cara marginnya dihitung</h2>
          <p className="mt-4 max-w-[52ch] text-lg text-muted">
            Harga jual dikurangi semua potongan dan biaya untuk satu unit. Sisanya adalah laba, dan laba dibagi harga jual adalah
            margin.
          </p>
          <p className="mt-4 max-w-[52ch] text-muted">
            Contohnya {produk.nama}, terjual {angka(produk.unit)} unit dengan HPP {rupiah(produk.hpp!)} dan total iklan{" "}
            {rupiah(produk.iklan_total)}. Tarifnya ilustrasi:{" "}
            {tarif.map((t) => `${t.nama.toLowerCase()} ${persen(t.tarif_bp)}`).join(" dan ")}.
          </p>
        </div>
        <dl className="rounded-panel bg-surface p-6 md:p-8">
          <div className="flex justify-between gap-4 border-b border-garis pb-3 font-bold">
            <dt>Harga jual</dt>
            <dd className="angka">{rupiah(hasil.p)}</dd>
          </div>
          {hasil.rincian
            .filter((b) => b.rp > 0)
            .map((b) => (
              <div key={b.nama} className="flex justify-between gap-4 pt-3 text-muted">
                <dt>{b.nama}</dt>
                <dd className="angka">{rupiah(-b.rp)}</dd>
              </div>
            ))}
          <div className="mt-3 flex justify-between gap-4 border-t border-garis pt-3 font-bold">
            <dt>Laba per unit</dt>
            <dd className="angka">{rupiah(hasil.laba!)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 pt-1 font-bold">
            <dt>Margin</dt>
            <dd className="angka text-2xl text-sehat">{margin(hasil.margin_bp!)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
