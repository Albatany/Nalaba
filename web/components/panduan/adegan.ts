import type { IdLangkah } from "@/components/toko/penanda-langkah";
import panduan from "@/lib/panduan.json";
import type { Langkah, ProductRow, Proposal, Riwayat, Run, Toko } from "@/lib/tipe";

/** Keadaan toko tiruan. Bentuknya sama dengan jawaban API, angkanya dari mesin hitung. */
export type Keadaan = {
  langkah: IdLangkah;
  sibuk?: "contoh";
  tujuan: string;
  jejak: Langkah[];
  berjalan: boolean;
  run: Run | null;
  riwayat: Riwayat[];
};

export type Alat = {
  /** Jalankan pointer ke sebuah elemen `data-demo`. */
  tunjuk: (sasaran: string) => Promise<void>;
  /** Tunjuk lalu tekan elemen itu sungguhan, sehingga komponen aslinya yang bereaksi. */
  klik: (sasaran: string) => Promise<void>;
  /** Gulir panggung supaya elemen ini terlihat, tanpa memindahkan pointer. */
  ikuti: (sasaran: string) => Promise<void>;
  ketik: (sasaran: string, teks: string) => Promise<void>;
  tunggu: (ms: number) => Promise<void>;
  ubah: (baru: Partial<Keadaan> | ((k: Keadaan) => Partial<Keadaan>)) => void;
};

type Adegan = {
  judul: string;
  keterangan: string;
  awal: Keadaan;
  /** Keadaan dan sorotan untuk perangkat yang meminta gerak seminimal mungkin. */
  diam: { keadaan: Keadaan; sorot: string };
  jalan: (a: Alat) => Promise<void>;
};

const data = panduan as unknown as {
  produk: ProductRow[];
  ringkasan: { baris: number; pesanan: number; pesananBatal: number; dilewati: number };
  toko: Pick<Toko, "produk" | "margin" | "tarif" | "biaya_proses" | "batas">;
  run: Run;
};

export const TOKO_DEMO = data.toko;
export const PRODUK_DEMO = data.produk;
export const RINGKASAN_DEMO = data.ringkasan;
export const RUN_DEMO = data.run;

const HPP_KOSONG = "14.000";
const TUJUAN = data.run.tujuan;

const kosong: Keadaan = { langkah: "unggah", tujuan: "", jejak: [], berjalan: false, run: null, riwayat: [] };

export const catat = (u: Proposal, id: number): Riwayat => ({
  id,
  waktu: "2027-01-02T07:30:00Z",
  sku: u.sku,
  nama: u.nama,
  status: "diterapkan",
  harga_awal_lama: u.harga_awal_lama,
  harga_jual_lama: u.harga_jual_lama,
  harga_awal_baru: u.harga_awal_baru,
  harga_jual_baru: u.harga_jual_baru,
  margin_bp_lama: u.margin_bp_lama,
  margin_bp_baru: u.margin_bp_baru,
});

/** Setujui satu usulan: statusnya berubah dan catatannya masuk riwayat. */
export const setujui = (k: Keadaan, id: string): Partial<Keadaan> => {
  const u = k.run?.usulan.find((x) => x.id === id);
  if (!k.run || !u) return {};
  return {
    run: { ...k.run, usulan: k.run.usulan.map((x) => (x.id === id ? { ...x, status: "diterapkan" as const } : x)) },
    riwayat: [catat(u, k.riwayat.length + 1), ...k.riwayat],
  };
};

const ditinjau: Keadaan = { ...kosong, langkah: "usulan", tujuan: TUJUAN, run: data.run };
const diputuskan: Keadaan = { ...ditinjau, ...setujui(ditinjau, data.run.usulan[0].id) };

export const ADEGAN: Adegan[] = [
  {
    judul: "Masuk ke Toko saya",
    keterangan: "Unggah berkas ekspor pesanan dari Shopee, atau tekan Coba data contoh untuk melihat-lihat dulu.",
    awal: kosong,
    diam: { keadaan: kosong, sorot: "data-contoh" },
    async jalan({ tunjuk, klik, tunggu, ubah }) {
      await tunjuk("pilih-berkas");
      await tunggu(900);
      await klik("data-contoh");
      ubah({ sibuk: "contoh" });
      await tunggu(900);
      ubah({ sibuk: undefined, langkah: "periksa" });
      await tunggu(1200);
    },
  },
  {
    judul: "Periksa data dan isi HPP",
    keterangan: "Pesanan sudah diringkas menjadi satu baris per produk. Kamu tinggal mengisi HPP yang masih kosong.",
    awal: { ...kosong, langkah: "periksa" },
    diam: { keadaan: { ...kosong, langkah: "periksa" }, sorot: "isi-hpp" },
    async jalan({ klik, ketik, tunggu }) {
      await tunggu(600);
      await ketik("isi-hpp", HPP_KOSONG);
      await tunggu(500);
      await klik("simpan-biaya");
      await tunggu(1100);
    },
  },
  {
    judul: "Baca marginnya",
    keterangan: "Produk di bawah target tampil paling atas. Buka barisnya untuk melihat ke mana harga jualnya pergi.",
    awal: { ...kosong, langkah: "margin" },
    diam: { keadaan: { ...kosong, langkah: "margin" }, sorot: "produk-bawah" },
    async jalan({ klik, ikuti, tunggu }) {
      await tunggu(2400);
      await klik("produk-bawah");
      await ikuti("rincian");
      await tunggu(2600);
      await klik("susun-usulan");
      await tunggu(900);
    },
  },
  {
    judul: "Beri target",
    keterangan: "Tulis target dengan bahasamu sendiri: margin paling sedikit berapa, dan harga boleh naik sampai berapa.",
    awal: { ...kosong, langkah: "usulan" },
    diam: { keadaan: { ...kosong, langkah: "usulan", tujuan: TUJUAN }, sorot: "tujuan" },
    async jalan({ klik, ketik, tunggu }) {
      await tunggu(400);
      await ketik("tujuan", TUJUAN);
      await tunggu(400);
      await klik("jalankan");
      await tunggu(300);
    },
  },
  {
    judul: "Agen bekerja",
    keterangan: "Agen memilih alat, mencoba strategi lain bila yang pertama gagal, dan setiap langkahnya terlihat.",
    awal: { ...kosong, langkah: "usulan", tujuan: TUJUAN, berjalan: true },
    diam: { keadaan: ditinjau, sorot: "jejak" },
    async jalan({ tunjuk, ikuti, tunggu, ubah }) {
      await tunjuk("jejak");
      for (const l of data.run.jejak) {
        await tunggu(l.alat === "pahami_target" ? 900 : 620);
        ubah((k) => ({ jejak: [...k.jejak, l] }));
        await tunggu(60);
        await ikuti("jejak-akhir");
      }
      await tunggu(700);
      ubah({ berjalan: false, run: data.run });
      await tunggu(900);
    },
  },
  {
    judul: "Tinjau, lalu setujui",
    keterangan: "Bandingkan harga dan margin lama dengan yang baru. Harga hanya berubah setelah kamu menekan Setujui.",
    awal: ditinjau,
    diam: { keadaan: ditinjau, sorot: "setujui" },
    async jalan({ tunjuk, klik, tunggu }) {
      await tunjuk("kartu-usulan");
      await tunggu(1600);
      await klik("setujui");
      await tunggu(2800);
    },
  },
  {
    judul: "Lihat riwayat",
    keterangan: "Setiap keputusan tercatat. Tombol Hapus data saya menghapus semuanya kapan pun kamu mau.",
    awal: diputuskan,
    diam: { keadaan: { ...diputuskan, langkah: "riwayat" }, sorot: "hapus" },
    async jalan({ tunjuk, klik, tunggu }) {
      await klik("langkah-riwayat");
      await tunggu(1400);
      await tunjuk("hapus");
      await tunggu(1600);
    },
  },
];
