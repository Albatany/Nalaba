const bulat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const desimal = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const duaDesimal = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const jam = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

export const angka = (n: number) => bulat.format(n);

export const rupiah = (n: number) => `${n < 0 ? "-" : ""}Rp${bulat.format(Math.abs(n))}`;

/** Basis poin menjadi persen ringkas untuk target dan tarif, misalnya 1500 menjadi "15%". */
export const persen = (bp: number) => `${desimal.format(bp / 100)}%`;

/** Margin selalu dua desimal supaya sejajar dalam tabel, misalnya 1510 menjadi "15,10%". */
export const margin = (bp: number) => `${duaDesimal.format(bp / 100)}%`;

export const waktuWib = (iso: string) => `${jam.format(new Date(iso))} WIB`;
