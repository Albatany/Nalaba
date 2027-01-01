import { ArrowRight, ChevronDown, CornerDownRight } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { REPOSITORI } from "@/components/kerangka/footer";
import { Halaman } from "@/components/kerangka/halaman";
import { TAUTAN_CONTOH } from "@/components/kerangka/header";
import { BatangMargin } from "@/components/toko/batang-margin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import demo from "@/lib/demo.json";
import { margin, rupiah } from "@/lib/format";
import { ALAMAT, DESKRIPSI } from "@/lib/situs";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const LANGKAH = [
  {
    judul: "Impor",
    gambar: "langkah-1-impor",
    alt: "Baris ekspor pesanan diringkas menjadi label produk, kolom pembeli dibiarkan kosong",
    teks: "Unggah ekspor pesanan Shopee. Berkas dibaca di perangkatmu, data pembeli tidak ikut terkirim.",
  },
  {
    judul: "Diagnosis",
    gambar: "langkah-2-diagnosis",
    alt: "Empat produk dibandingkan dengan garis target, satu produk labanya terlalu tipis",
    teks: "Tiap produk dihitung setelah semua potongan. Yang di bawah target terlihat beserta penyebabnya.",
  },
  {
    judul: "Usulan",
    gambar: "langkah-3-usulan",
    alt: "Harga 50.400 diusulkan menjadi 52.600, titik persetujuannya masih kosong",
    teks: "Agen mencoba strategi harga dalam batasmu, lalu menyusun usulan untuk tiap produk.",
  },
  {
    judul: "Persetujuan",
    gambar: "langkah-4-setujui",
    alt: "Tombol Setujui ditekan, garis margin naik dan titik keputusan terisi",
    teks: "Kamu menyetujui, mengubah, atau menolak. Sebelum itu tidak ada harga yang berubah.",
  },
];

const FITUR = [
  ["Impor dan konversi", "Ekspor mentah Shopee diringkas menjadi satu baris per SKU, tanpa menyusun ulang kolomnya."],
  ["Diagnosis margin", "Laba dan margin bersih tiap produk, lengkap dengan ke mana saja harga jualnya pergi."],
  ["Simulasi strategi", "Mengurangi diskon dan menaikkan harga dibandingkan. Target yang mustahil dikatakan mustahil."],
  ["Pemeriksaan perubahan biaya", "Ubah tarif, lalu lihat produk mana yang jatuh di bawah target sebelum tarifnya berlaku."],
  ["Persetujuan dan riwayat", "Setiap keputusanmu tercatat, dengan harga dan margin sebelum serta sesudahnya."],
];

const TARGET = [
  "Margin minimal 15%, harga naik maksimal 10%",
  "Jaga margin 20%, tapi harga jangan naik lebih dari 8%",
  "Aku mau untung 18% dari tiap produk, naik paling banyak 12%",
  "Margin 25% dengan kenaikan harga maksimal 3%",
];

const TANYA = [
  [
    "Apakah aku perlu membuat akun?",
    "Tidak. Nalaba mengenali tokomu lewat kode acak yang tersimpan di peramban ini. Bila dibuka dari perangkat lain, datanya tidak ikut.",
  ],
  [
    "Berapa lama dataku disimpan?",
    "Paling lama 48 jam, lalu terhapus sendiri. Tombol Hapus data saya menghapusnya saat itu juga. Berkas aslinya tidak pernah kami simpan.",
  ],
  [
    "Apakah toko Shopee asliku ikut berubah?",
    "Tidak. Perubahan hanya terjadi di toko simulasi. Kamu sendiri yang memasukkan harga baru di Seller Centre.",
  ],
  [
    "Siapa yang menghitung angkanya?",
    "Kode biasa, bukan AI. Model AI hanya memahami targetmu, memilih alat, dan menulis penjelasan, jadi ia tidak bisa mengarang angka.",
  ],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: "Nalaba",
      url: ALAMAT,
      description: DESKRIPSI,
      inLanguage: "id",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: 0, priceCurrency: "IDR" },
      sameAs: REPOSITORI,
    },
    {
      "@type": "FAQPage",
      mainEntity: TANYA.map(([name, text]) => ({
        "@type": "Question",
        name,
        acceptedAnswer: { "@type": "Answer", text },
      })),
    },
  ],
};

export default function Beranda() {
  return (
    <Halaman>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Hero />
      <CaraKerja />
      <Fitur />
      <ContohHasil />
      <PembagianTugas />
      <BeriTarget />
      <Pertanyaan />
      <Ajakan />
    </Halaman>
  );
}

function Hero() {
  return (
    <section className="wadah grid items-center gap-x-14 gap-y-10 py-10 lg:min-h-[min(calc(100dvh-var(--tinggi-header)),48rem)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-8">
      <div className="flex flex-col items-start">
        <h1 className="text-sampul">
          <span className="inline-block">Jaga untungmu,</span> <span className="inline-block">kamu yang memutuskan.</span>
        </h1>
        <p className="mt-5 max-w-[46ch] text-lg text-muted">
          Nalaba mencari produk Shopee yang marginnya bocor, menyusun harga baru, lalu menunggu persetujuanmu.
        </p>
        <Form
          action="/app"
          className="mt-8 grid w-full max-w-xl grid-cols-2 items-end gap-x-4 gap-y-4 rounded-panel border border-garis bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:p-5"
        >
          <input type="hidden" name="contoh" value="1" />
          <IsianPersen id="target" label="Margin minimal" bawaan={15} maks={60} />
          <IsianPersen id="naik" label="Naik maksimal" bawaan={10} maks={100} />
          <Button type="submit" className="col-span-2 sm:col-span-1">
            Coba sekarang
          </Button>
        </Form>
        <p className="mt-3 text-sm text-muted">Memakai data contoh, tanpa akun.</p>
        <p className="mt-5 flex flex-wrap gap-x-7">
          <Link href="/app" className="tautan inline-flex min-h-11 items-center">
            Unggah data
          </Link>
          <Link href="/panduan" className="tautan inline-flex min-h-11 items-center">
            Lihat panduan
          </Link>
        </p>
      </div>
      <picture>
        <source srcSet="/brand/hero-gerak.svg" media="(prefers-reduced-motion: no-preference)" />
        <img
          src="/brand/hero.svg"
          width={640}
          height={490}
          fetchPriority="high"
          alt="Grafik berbentuk huruf N: margin turun dari 15,07% ke 12,07% saat ongkir naik, lalu kembali ke 15,03% setelah kamu menyetujui harga Rp52.600"
          className="mx-auto h-auto w-full max-w-xl"
        />
      </picture>
    </section>
  );
}

function IsianPersen({ id, label, bawaan, maks }: { id: string; label: string; bawaan: number; maks: number }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={id}
          type="number"
          inputMode="decimal"
          min={0}
          max={maks}
          step="any"
          required
          defaultValue={bawaan}
          className="angka pr-9 font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-muted">
          %
        </span>
      </div>
    </div>
  );
}

function KepalaBagian({ judul, tautan, teks }: { judul: string; teks?: string; tautan?: { href: string; label: string } }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="max-w-2xl">
        <h2 className="text-bagian">{judul}</h2>
        {teks && <p className="mt-4 text-lg text-muted">{teks}</p>}
      </div>
      {tautan && (
        <Link href={tautan.href} className="tautan inline-flex min-h-11 items-center">
          {tautan.label}
        </Link>
      )}
    </div>
  );
}

function CaraKerja() {
  return (
    <section id="cara-kerja" className="wadah pt-16 pb-24 md:pt-20 md:pb-32">
      <KepalaBagian judul="Cara kerja" tautan={{ href: "/panduan", label: "Lihat panduan lengkap" }} />
      <ol className="mt-10 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {LANGKAH.map(({ judul, gambar, alt, teks }) => (
          <li key={judul} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-x-5 sm:block">
            <img
              src={`/brand/${gambar}.svg`}
              width={400}
              height={300}
              loading="lazy"
              decoding="async"
              alt={alt}
              className="h-auto w-full rounded-kendali sm:rounded-panel"
            />
            <div className="sm:mt-5">
              <h3 className="text-sub">{judul}</h3>
              <p className="mt-1.5 text-muted">{teks}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Fitur() {
  return (
    <section className="bg-cream py-20 md:py-28">
      <div className="wadah grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <h2 className="text-bagian lg:sticky lg:top-28 lg:self-start">Yang bisa dilakukan Nalaba</h2>
        <dl className="border-t border-garis">
          {FITUR.map(([nama, teks]) => (
            <div key={nama} className="grid gap-x-8 gap-y-1 border-b border-garis py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <dt className="text-sub font-bold">{nama}</dt>
              <dd className="text-muted">{teks}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ContohHasil() {
  const { usulan } = demo.ongkir_naik;
  const target = demo.batas.target_margin_bp;
  return (
    <section className="wadah py-24 md:py-32">
      <KepalaBagian
        judul="Contoh hasil"
        teks="Ongkir naik dari 6% ke 9%, dan lima produk ini jatuh di bawah target 15%. Setelah usulannya disetujui, semuanya kembali."
        tautan={{ href: TAUTAN_CONTOH, label: "Buka toko contoh" }}
      />
      <ul className="mt-12 flex flex-col">
        {usulan.map((u) => (
          <li
            key={u.sku}
            className="grid items-center gap-x-10 gap-y-3 border-t border-garis py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_11rem]"
          >
            <div>
              <p className="font-bold">{u.nama}</p>
              <p className="angka flex items-center gap-2 text-muted">
                <span className="sr-only">Harga dari</span>
                {rupiah(u.harga_jual_lama)}
                <ArrowRight aria-hidden="true" className="size-4" />
                <span className="sr-only">menjadi</span>
                <span className="text-ink">{rupiah(u.harga_jual_baru)}</span>
              </p>
            </div>
            <BatangMargin bp={u.margin_bp_baru} pembandingBp={u.margin_bp_lama} targetBp={target} maksBp={2000} className="my-2" />
            <p className="angka flex items-baseline gap-3 md:justify-end">
              <span className="sr-only">Margin dari</span>
              <span className="text-bawah">{margin(u.margin_bp_lama)}</span>
              <span className="sr-only">menjadi</span>
              <span className="text-xl font-bold text-sehat">{margin(u.margin_bp_baru)}</span>
            </p>
          </li>
        ))}
      </ul>
      <p className="border-t border-garis pt-4 text-sm text-muted">
        Garis tegak adalah target 15%, lingkaran adalah margin sebelum disetujui. Produk dan angkanya sintetis, dengan asumsi
        jumlah terjual tetap.
      </p>
    </section>
  );
}

function PembagianTugas() {
  const tugas: { judul: string; teks: string; kelas: string; isi?: ReactNode }[] = [
    {
      judul: "Agen menyusun",
      teks: "Memahami targetmu, memilih alat, lalu mencoba strategi lain bila yang pertama gagal.",
      kelas: "bg-mint md:pt-16",
    },
    {
      judul: "Kode menghitung",
      teks: "Semua harga, laba, dan margin berasal dari rumus yang diuji, tidak pernah dari tebakan model.",
      kelas: "bg-cream md:pt-28",
    },
    {
      judul: "Kamu menyetujui",
      teks: "Alat untuk mengubah harga tidak diberikan ke agen. Hanya keputusanmu yang bisa menjalankannya.",
      kelas: "bg-ink text-paper md:pt-40",
    },
  ];
  return (
    <section className="wadah pb-24 md:pb-32">
      <h2 className="text-bagian">Siapa mengerjakan apa</h2>
      <div className="mt-10 grid items-end gap-4 md:grid-cols-3">
        {tugas.map(({ judul, teks, kelas }, i) => (
          <div key={judul} className={`relative rounded-panel p-7 ${kelas}`}>
            {i === 2 && <span aria-hidden="true" className="mb-6 block size-9 rounded-full bg-sakura md:absolute md:top-8 md:left-7 md:size-14" />}
            <h3 className="text-2xl">{judul}</h3>
            <p className={i === 2 ? "mt-2" : "mt-2 text-muted"}>{teks}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function BeriTarget() {
  return (
    <section className="bg-bawah-latar py-20 md:py-28">
      <div className="wadah grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-center">
        <div>
          <h2 className="text-bagian">Beri target ke agen</h2>
          <p className="mt-4 max-w-[44ch] text-lg">
            Tulis dengan bahasamu sendiri. Pilih satu contoh untuk memuat data contoh dan langsung melihat agen bekerja.
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {TARGET.map((t) => (
            <li key={t}>
              <Link
                href={`/app?contoh=1&jalan=1&tujuan=${encodeURIComponent(t)}`}
                className="flex min-h-15 items-center justify-between gap-4 rounded-kendali border border-garis-isian bg-surface px-5 py-3 font-bold transition-colors duration-150 hover:border-ink hover:bg-paper"
              >
                {t}
                <CornerDownRight aria-hidden="true" className="size-5 shrink-0 text-link" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Pertanyaan() {
  return (
    <section id="pertanyaan" className="wadah grid gap-x-16 gap-y-8 py-24 md:py-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <h2 className="text-bagian">Pertanyaan umum</h2>
      <div className="border-t border-garis">
        {TANYA.map(([tanya, jawab]) => (
          <details key={tanya} className="group border-b border-garis">
            <summary className="flex min-h-16 items-center justify-between gap-4 py-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
              {tanya}
              <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform duration-240 ease-halus group-open:rotate-180" />
            </summary>
            <p className="max-w-[62ch] pb-6 text-muted">{jawab}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Ajakan() {
  return (
    <section id="privasi" className="wadah pb-24 md:pb-32">
      <div className="grid overflow-hidden rounded-panel bg-cream md:grid-cols-2">
        <h2 className="flex items-end bg-sakura p-8 pt-20 text-[clamp(2.25rem,1.5rem+3vw,3.75rem)] leading-[1.05] tracking-tight text-on-primary md:min-h-80 md:p-10">
          Coba tanpa akun
        </h2>
        <div className="flex flex-col items-start justify-center gap-5 p-8 md:p-10">
          <p className="max-w-[46ch] text-lg">
            Data tokomu terhapus dalam 48 jam, atau kapan saja kamu mau. Hanya angka ringkas dan kode SKU yang diproses layanan
            AI pihak ketiga, tidak pernah data pembeli.
          </p>
          <Button asChild size="lg">
            <Link href={TAUTAN_CONTOH}>Coba data contoh</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
