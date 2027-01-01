const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** Alamat produksi. Tanpa ini thumbnail menunjuk ke localhost saat tautannya dibagikan. */
export const ALAMAT = domain ? `https://${domain}` : "http://localhost:3000";

export const JUDUL = "Nalaba, agen AI penjaga margin untuk penjual Shopee";
export const DESKRIPSI =
  "Temukan produk Shopee yang marginnya di bawah target, lihat penyebabnya, dan setujui harga baru yang disusun agen AI. Gratis dicoba tanpa akun.";
