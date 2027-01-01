export type Sel = string | number | boolean | Date | null | undefined;
export type Lembar = { nama: string; baris: Sel[][] };

/** Judul kolom yang dikenal, sudah dinormalkan: huruf kecil, tanpa tanda baca. Yang pertama dipakai sebagai label. */
const EKSPOR = {
  pesanan: ["no pesanan", "nomor pesanan", "order id", "order sn", "order no"],
  status: ["status pesanan", "order status"],
  sku: ["nomor referensi sku", "no referensi sku", "sku reference no", "reference sku"],
  sku_induk: ["sku induk", "parent sku reference no", "parent sku"],
  nama: ["nama produk", "product name"],
  variasi: ["nama variasi", "variation name"],
  harga_awal: ["harga awal", "original price"],
  harga_jual: ["harga setelah diskon", "deal price"],
  jumlah: ["jumlah", "quantity", "kuantitas", "qty"],
  retur: ["returned quantity", "jumlah dikembalikan", "jumlah produk dikembalikan"],
  voucher: ["voucher ditanggung penjual", "seller voucher"],
} as const;

const TEMPLAT = {
  sku: ["sku"],
  nama: ["nama produk"],
  harga_awal: ["harga awal"],
  harga_jual: ["harga jual"],
  unit: ["unit terjual"],
  pesanan: ["jumlah pesanan"],
  voucher_unit: ["voucher per unit"],
  retur_unit: ["unit retur"],
  hpp: ["hpp"],
  kemasan: ["kemasan"],
  iklan_total: ["total iklan"],
  biaya_retur_total: ["total biaya retur"],
} as const;

export type KolomEkspor = keyof typeof EKSPOR;
export type KolomTemplat = keyof typeof TEMPLAT;
export type PetaEkspor = Partial<Record<KolomEkspor, number>>;
type PetaTemplat = Partial<Record<KolomTemplat, number>>;

type Isi = { judul: string[]; baris: Sel[][] };
export type LembarDikenali =
  | (Isi & { jenis: "ekspor"; peta: PetaEkspor })
  | (Isi & { jenis: "templat"; peta: PetaTemplat });
export type LembarAsing = Isi & { jenis: "tidak_dikenal"; peta: PetaEkspor };

/** Cukup untuk menghitung unit dan harga. Kolom lain boleh tidak ada saat dipetakan manual. */
export const WAJIB_MANUAL: KolomEkspor[] = ["nama", "harga_jual", "jumlah"];
const WAJIB_TEMPLAT: KolomTemplat[] = ["sku", "nama", "harga_awal", "harga_jual", "unit", "pesanan"];

// Judul selalu di dekat awal berkas, kadang didahului nama laporan dan periode.
const BARIS_DIPERIKSA = 30;

export const teksSel = (sel: Sel): string => (sel === null || sel === undefined ? "" : String(sel).trim());

const normal = (sel: Sel) =>
  teksSel(sel)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function petakan<K extends string>(judul: Sel[], kamus: Record<K, readonly string[]>): Partial<Record<K, number>> {
  const bersih = judul.map(normal);
  const peta: Partial<Record<K, number>> = {};
  for (const kolom of Object.keys(kamus) as K[]) {
    const i = bersih.findIndex((j) => kamus[kolom].includes(j));
    if (i >= 0) peta[kolom] = i;
  }
  return peta;
}

const lengkap = (p: PetaEkspor) =>
  p.pesanan !== undefined &&
  (p.sku !== undefined || p.sku_induk !== undefined) &&
  WAJIB_MANUAL.every((k) => p[k] !== undefined);

/** Kenali berkas dari judul kolomnya, bukan dari nama berkas atau urutan lembarnya. */
export function kenaliLembar(semua: Lembar[]): LembarDikenali | LembarAsing {
  let terdekat: LembarAsing = { jenis: "tidak_dikenal", peta: {}, judul: [], baris: [] };
  let nilaiTerdekat = -1;

  for (const { baris } of semua) {
    for (let i = 0; i < Math.min(baris.length, BARIS_DIPERIKSA); i++) {
      const isi = { judul: Array.from(baris[i], teksSel), baris: baris.slice(i + 1) };
      const ekspor = petakan(baris[i], EKSPOR);
      if (lengkap(ekspor)) return { jenis: "ekspor", peta: ekspor, ...isi };
      const templat = petakan(baris[i], TEMPLAT);
      if (WAJIB_TEMPLAT.every((k) => templat[k] !== undefined)) return { jenis: "templat", peta: templat, ...isi };

      // Tebakan untuk pemetaan manual: baris dengan judul dikenal terbanyak, lalu kolom terisi terbanyak.
      const nilai = Object.keys(ekspor).length * 1000 + isi.judul.filter(Boolean).length;
      if (isi.baris.length > 0 && nilai > nilaiTerdekat) {
        nilaiTerdekat = nilai;
        terdekat = { jenis: "tidak_dikenal", peta: ekspor, ...isi };
      }
    }
  }
  return terdekat;
}
