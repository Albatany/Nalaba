// Ribuan bergaya Indonesia (50.400) atau Inggris (50,400), desimal paling banyak dua angka.
const POLA = /^(\d{1,3}([.,])\d{3}(?:\2\d{3})*|\d+)(?:([.,])(\d{1,2}))?$/;

/** Baca jumlah atau rupiah. "50.400", "Rp50.400", dan 50400 semuanya 50400. Selain angka hasilnya null. */
export function bacaAngka(nilai: unknown): number | null {
  if (typeof nilai === "number") return Number.isFinite(nilai) && nilai >= 0 ? Math.round(nilai) : null;
  if (typeof nilai !== "string") return null;
  const cocok = POLA.exec(nilai.replace(/^\s*(rp|idr)\.?/i, "").replace(/\s/g, ""));
  if (!cocok || (cocok[2] && cocok[2] === cocok[3])) return null;
  return Math.round(Number(`${cocok[1].replace(/[.,]/g, "")}.${cocok[4] ?? 0}`));
}

/** Persen menjadi basis poin. "6,5", "6.5", dan "6,5%" semuanya 650. */
export function bacaPersen(teks: string): number | null {
  const cocok = /^(\d{1,3})(?:[.,](\d{1,2}))?\s*%?$/.exec(teks.trim());
  if (!cocok) return null;
  const bp = Number(cocok[1]) * 100 + Number((cocok[2] ?? "").padEnd(2, "0"));
  return bp <= 10_000 ? bp : null;
}
