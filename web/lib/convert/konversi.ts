import type { components } from "@/lib/api-types";
import { bacaAngka } from "./angka";
import { teksSel, type KolomTemplat, type LembarDikenali, type PetaEkspor, type Sel } from "./kolom";

export type ProductRow = components["schemas"]["ProductRow"];

export type Masalah = {
  jenis: "sku_kosong" | "sku_ganda" | "angka_tidak_terbaca";
  nama: string;
  baris: number;
  unit: number;
};

export type HasilKonversi = {
  produk: ProductRow[];
  masalah: Masalah[];
  ringkasan: { baris: number; pesanan: number; pesananBatal: number; dilewati: number };
};

export const BATAS_SKU = 500;

// Harga di bawah ini berarti titik ribuan hilang, misalnya 50.400 tersimpan sebagai 50,4.
const HARGA_TERENDAH = 100;

type Opsi = { skuDariNama?: boolean };

/** Ringkas berkas menjadi satu baris per SKU. Hanya kolom produk yang dibaca, data pembeli tidak pernah disentuh. */
export function konversi(lembar: LembarDikenali, opsi: Opsi = {}): HasilKonversi {
  const hasil = lembar.jenis === "ekspor" ? dariEkspor(lembar.baris, lembar.peta, opsi) : dariTemplat(lembar.baris, lembar.peta, opsi);
  const urut = hasil.produk.sort((a, b) => b.unit - a.unit);
  return {
    ...hasil,
    produk: urut.slice(0, BATAS_SKU),
    ringkasan: { ...hasil.ringkasan, dilewati: Math.max(urut.length - BATAS_SKU, 0) },
  };
}

function pencatatMasalah() {
  const catatan = new Map<string, Masalah>();
  return {
    catat(jenis: Masalah["jenis"], nama: string, unit = 0) {
      const kunci = `${jenis}|${nama}`;
      const ada = catatan.get(kunci) ?? { jenis, nama, baris: 0, unit: 0 };
      catatan.set(kunci, { ...ada, baris: ada.baris + 1, unit: ada.unit + unit });
    },
    daftar: () => [...catatan.values()],
  };
}

type Barang = { sku: string; nama: string; awal: number; jual: number; jumlah: number; retur: number; voucher: number };

function dariEkspor(baris: Sel[][], peta: PetaEkspor, opsi: Opsi): HasilKonversi {
  const masalah = pencatatMasalah();
  const pesanan = new Map<string, Barang[]>();
  const sah = new Set<string>();
  const batal = new Set<string>();
  let jumlahBaris = 0;

  baris.forEach((b, i) => {
    const teks = (kolom: keyof PetaEkspor) => (peta[kolom] === undefined ? "" : teksSel(b[peta[kolom]]));
    const angka = (kolom: keyof PetaEkspor) => (peta[kolom] === undefined ? null : bacaAngka(b[peta[kolom]]));

    const nomor = teks("pesanan") || `baris ${i}`;
    const nama = [teks("nama"), teks("variasi")].filter(Boolean).join(", ").slice(0, 255);
    if (!nama && !teks("sku") && !teks("pesanan")) return;
    jumlahBaris++;

    if (/^(di)?batal|^cancel/i.test(teks("status"))) {
      batal.add(nomor);
      return;
    }

    const jual = angka("harga_jual");
    const jumlah = angka("jumlah");
    if (jual === null || jual < HARGA_TERENDAH || !jumlah) {
      masalah.catat("angka_tidak_terbaca", nama || teks("sku"));
      return;
    }
    const cadangan = [teks("sku_induk"), teks("sku_induk") && teks("variasi")].filter(Boolean).join(" ");
    const sku = (teks("sku") || cadangan || (opsi.skuDariNama ? nama : "")).slice(0, 120);
    if (!sku) {
      masalah.catat("sku_kosong", nama, jumlah);
      return;
    }

    sah.add(nomor);
    const isi = pesanan.get(nomor) ?? [];
    isi.push({
      sku,
      nama: nama || sku,
      awal: Math.max(angka("harga_awal") ?? jual, jual),
      jual,
      jumlah,
      retur: Math.min(angka("retur") ?? 0, jumlah),
      voucher: angka("voucher") ?? 0,
    });
    pesanan.set(nomor, isi);
  });

  const voucherBerulang = cekVoucherBerulang([...pesanan.values()]);
  const total = new Map<string, Barang & { pesanan: number }>();
  for (const isi of pesanan.values()) {
    const voucher = voucherBerulang ? isi[0].voucher : isi.reduce((j, b) => j + b.voucher, 0);
    const nilai = isi.reduce((j, b) => j + b.jual * b.jumlah, 0);
    const bagian = 1 / new Set(isi.map((b) => b.sku)).size;
    const sudah = new Set<string>();
    for (const b of isi) {
      const t = total.get(b.sku) ?? { ...b, awal: 0, jual: 0, jumlah: 0, retur: 0, voucher: 0, pesanan: 0 };
      t.awal += b.awal * b.jumlah;
      t.jual += b.jual * b.jumlah;
      t.jumlah += b.jumlah;
      t.retur += b.retur;
      t.voucher += (voucher * b.jual * b.jumlah) / nilai;
      if (!sudah.has(b.sku)) t.pesanan += bagian;
      sudah.add(b.sku);
      total.set(b.sku, t);
    }
  }

  return {
    produk: [...total.values()].map((t) => ({
      sku: t.sku,
      nama: t.nama,
      harga_awal: Math.round(t.awal / t.jumlah),
      harga_jual: Math.round(t.jual / t.jumlah),
      unit: t.jumlah,
      pesanan: String(Number(t.pesanan.toFixed(4))),
      voucher_unit: Math.round(t.voucher / t.jumlah),
      retur_unit: t.retur,
      hpp: null,
      kemasan: 0,
      iklan_total: 0,
      biaya_retur_total: 0,
    })),
    masalah: masalah.daftar(),
    ringkasan: { baris: jumlahBaris, pesanan: sah.size, pesananBatal: batal.size, dilewati: 0 },
  };
}

/**
 * Voucher ditulis per pesanan, dan biasanya diulang di tiap baris pesanan itu. Bila ada satu saja pesanan
 * yang nilainya berbeda antarbaris, berkas ini menulis voucher per baris, jadi nilainya dijumlahkan.
 */
function cekVoucherBerulang(pesanan: Barang[][]): boolean {
  return pesanan.every((isi) => isi.every((b) => b.voucher === isi[0].voucher));
}

function dariTemplat(baris: Sel[][], peta: Partial<Record<KolomTemplat, number>>, opsi: Opsi): HasilKonversi {
  const masalah = pencatatMasalah();
  const produk = new Map<string, ProductRow>();
  let jumlahBaris = 0;

  for (const b of baris) {
    const teks = (kolom: KolomTemplat) => (peta[kolom] === undefined ? "" : teksSel(b[peta[kolom]]));
    if (!Object.values(peta).some((i) => teksSel(b[i]))) continue;
    jumlahBaris++;

    const nama = teks("nama").slice(0, 255);
    const sku = (teks("sku") || (opsi.skuDariNama ? nama : "")).slice(0, 120);
    if (!sku) {
      masalah.catat("sku_kosong", nama || `Baris ${jumlahBaris}`, bacaAngka(teks("unit")) ?? 0);
      continue;
    }
    if (produk.has(sku)) {
      masalah.catat("sku_ganda", sku);
      continue;
    }

    const wajib = (["harga_awal", "harga_jual", "unit", "pesanan"] as const).map((k) => bacaAngka(teks(k)));
    const pilihan = (["voucher_unit", "retur_unit", "hpp", "kemasan", "iklan_total", "biaya_retur_total"] as const).map(
      (k) => (teks(k) ? bacaAngka(teks(k)) : undefined),
    );
    const [awal, jual, unit, pesanan] = wajib;
    if (awal === null || jual === null || unit === null || pesanan === null || pilihan.includes(null)) {
      masalah.catat("angka_tidak_terbaca", nama || sku);
      continue;
    }
    const [voucher, retur, hpp, kemasan, iklan, biayaRetur] = pilihan;
    produk.set(sku, {
      sku,
      nama: nama || sku,
      harga_awal: Math.max(awal, jual),
      harga_jual: jual,
      unit,
      pesanan: String(pesanan),
      voucher_unit: voucher ?? 0,
      retur_unit: retur ?? 0,
      hpp: hpp ?? null,
      kemasan: kemasan ?? 0,
      iklan_total: iklan ?? 0,
      biaya_retur_total: biayaRetur ?? 0,
    });
  }

  return {
    produk: [...produk.values()],
    masalah: masalah.daftar(),
    ringkasan: { baris: jumlahBaris, pesanan: 0, pesananBatal: 0, dilewati: 0 },
  };
}
