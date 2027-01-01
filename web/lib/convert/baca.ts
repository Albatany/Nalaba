import type { Lembar, Sel } from "./kolom";

// shortcut: berkas dibaca di utas utama, pindahkan ke Web Worker bila penjual mengunggah lebih dari ini.
const BATAS_UKURAN = 15 * 1024 * 1024;

/** Baca .xlsx, .xls, atau .csv di peramban. Pustaka pembacanya baru dimuat saat dibutuhkan. */
export async function bacaBerkas(berkas: File): Promise<Lembar[]> {
  if (berkas.size === 0) throw new Error("Berkas ini kosong. Ekspor ulang dari Shopee, lalu unggah lagi.");
  if (berkas.size > BATAS_UKURAN)
    throw new Error("Berkas ini lebih dari 15 MB. Ekspor periode yang lebih pendek, misalnya satu bulan.");

  const [a, b] = new Uint8Array(await berkas.slice(0, 2).arrayBuffer());
  const excel = (a === 0x50 && b === 0x4b) || (a === 0xd0 && b === 0xcf);
  if (excel) return bacaExcel(await berkas.arrayBuffer());
  if (/\.(csv|txt)$/i.test(berkas.name)) return bacaCsv(await berkas.text());
  throw new Error("Berkas ini bukan .xlsx atau .csv. Unggah berkas ekspor dari Shopee, atau pakai templat Nalaba.");
}

async function bacaExcel(isi: ArrayBuffer): Promise<Lembar[]> {
  const { read, utils } = await import("xlsx");
  try {
    const buku = read(isi, { dense: true, cellFormula: false, cellHTML: false, cellText: false });
    return buku.SheetNames.map((nama) => ({
      nama,
      baris: utils.sheet_to_json<Sel[]>(buku.Sheets[nama], { header: 1, raw: true, defval: null, blankrows: false }),
    }));
  } catch {
    throw new Error("Berkas ini tidak bisa dibuka, mungkin rusak atau terkunci sandi. Ekspor ulang dari Shopee.");
  }
}

async function bacaCsv(teks: string): Promise<Lembar[]> {
  const { default: Papa } = await import("papaparse");
  const { data } = Papa.parse<string[]>(teks.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" });
  return [{ nama: "csv", baris: data }];
}
