import { expect, type Page } from "@playwright/test";
import { foto, periksaTataLetak, test } from "./alat";

const baris = (page: Page, nama: string) => page.locator("li").filter({ has: page.locator("summary", { hasText: nama }) });

test("alur penuh dari Beranda sampai hapus data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Coba sekarang" }).click();

  await test.step("margin dan dampak tarif", async () => {
    await expect(page.getByRole("heading", { name: /5 dari 11 produk di bawah target 15%/ })).toBeVisible();
    await expect(page).toHaveURL(/langkah=margin/);
    await expect(baris(page, "Tas kanvas polos")).toContainText("15,07%");
    await page.getByRole("textbox", { name: "Persen" }).nth(1).fill("9");
    await page.getByRole("button", { name: "Periksa dampak" }).click();
    await expect(page.getByRole("heading", { name: "2 produk jatuh di bawah target 15%" })).toBeVisible();
    await expect(baris(page, "Tas kanvas polos")).toContainText("12,07%");
    await page.locator("summary").filter({ hasText: "Tas kanvas polos" }).click();
    await expect(page.getByText("Ke mana Rp50.400 pergi")).toBeVisible();
    await page.waitForTimeout(900);
    await periksaTataLetak(page, "margin");
    await foto(page, "margin");
  });

  await test.step("usulan, lalu setujui, ubah, dan tolak", async () => {
    await page.getByRole("button", { name: "Susun usulan harga" }).click();
    await periksaTataLetak(page, "sebelum agen");
    await page.getByRole("button", { name: "Jalankan agen" }).click();
    await expect(page.getByRole("heading", { name: "5 usulan menunggu keputusanmu" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tidak bisa mencapai target dalam batasmu" })).toBeVisible();
    await expect(page.getByText("asumsi jumlah terjual tetap").first()).toBeVisible();
    await page.getByRole("button", { name: "Ubah harga Kotak makan bambu" }).click();
    await periksaTataLetak(page, "usulan");
    await foto(page, "usulan");

    const kolom = page.getByLabel("Harga jual yang kamu mau (Rp)");
    await kolom.fill("97.000");
    await page.getByRole("button", { name: "Hitung dan setujui" }).click();
    await expect(page.getByRole("heading", { name: "4 usulan menunggu keputusanmu" })).toBeVisible();
    await page.getByRole("button", { name: "Setujui usulan Tas kanvas polos" }).press("Enter");
    // Tombolnya hilang, jadi fokus pindah ke judul dan pengguna keyboard tidak mulai dari atas lagi.
    await expect(page.getByRole("heading", { name: "3 usulan menunggu keputusanmu" })).toBeFocused();
    await page.getByRole("button", { name: "Tolak usulan Botol minum cetak nama" }).click();
    await expect(page.getByRole("heading", { name: "2 usulan menunggu keputusanmu" })).toBeVisible();
    // Kartu yang sudah diputuskan pindah ke riwayat.
    await expect(page.locator("article").filter({ hasText: "Tas kanvas polos" })).toHaveCount(0);
  });

  await test.step("usulan tetap ada setelah halaman dimuat ulang", async () => {
    await page.reload();
    await expect(page.getByRole("heading", { name: "2 usulan menunggu keputusanmu" })).toBeVisible();
  });

  await test.step("harga baru berlaku di toko simulasi", async () => {
    await page.getByRole("button", { name: "Margin", exact: true }).click();
    await expect(baris(page, "Tas kanvas polos")).toContainText("15,03%");
    await expect(baris(page, "Botol minum cetak nama")).toContainText("10,53%");
  });

  await test.step("riwayat dan hapus data", async () => {
    await page.getByRole("button", { name: "Riwayat", exact: true }).click();
    await expect(page.getByRole("heading", { name: "2 harga baru diterapkan" })).toBeVisible();
    await expect(page.getByText("Rp52.600")).toBeVisible();
    await expect(page.getByText("Rp97.000")).toBeVisible();
    await expect(page.getByText(/WIB/).first()).toBeVisible();
    await periksaTataLetak(page, "riwayat");
    await foto(page, "riwayat");
    await page.getByRole("button", { name: "Hapus data saya" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("tidak bisa dikembalikan");
    await periksaTataLetak(page, "dialog hapus");
    await dialog.getByRole("button", { name: "Hapus data saya" }).click();
    await expect(page.getByRole("heading", { name: "Unggah ekspor pesanan Shopee" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Unggah ekspor pesanan Shopee" })).toBeVisible();
  });
});

test("unggah ekspor Shopee, isi HPP, lalu hitung margin", async ({ page }) => {
  const terkirim: string[] = [];
  page.on("request", (r) => r.method() !== "GET" && terkirim.push(r.postData() ?? ""));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Unggah ekspor pesanan Shopee" })).toBeVisible();
  await periksaTataLetak(page, "unggah");
  await foto(page, "unggah");

  await page.getByLabel("Berkas ekspor pesanan").setInputFiles("public/contoh-ekspor-shopee.xlsx");
  await expect(page.getByRole("heading", { name: /12 produk siap dihitung/ })).toBeVisible();
  await expect(page.getByText("37 pesanan batal tidak dihitung")).toBeVisible();
  await expect(page.getByText("HPP terisi 0 dari 12")).toBeVisible();

  const hpp = page.getByRole("textbox", { name: "HPP" });
  await hpp.first().evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text", "6.600\n9000\nRp14.200");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(hpp.nth(2)).toHaveValue("Rp14.200");
  await expect(page.getByText("HPP terisi 3 dari 12")).toBeVisible();
  await hpp.nth(3).fill("tujuh belas ribu");
  await page.getByRole("button", { name: "Simpan dan hitung margin" }).click();
  await expect(page.getByText("Tulis angka saja, misalnya 25.000.")).toBeVisible();
  await expect(hpp.nth(3)).toBeFocused();
  await periksaTataLetak(page, "periksa data");
  await foto(page, "periksa");
  await hpp.nth(3).fill("17.000");
  await page.getByRole("button", { name: "Simpan dan hitung margin" }).click();
  await expect(page.getByText("8 produk belum bisa dihitung karena HPP kosong.")).toBeVisible();

  // Kolom pembeli ada di berkas, tetapi tidak pernah meninggalkan peramban.
  expect(terkirim.length).toBeGreaterThan(0);
  for (const isi of terkirim) expect(isi).not.toMatch(/pembeli_contoh|Nama contoh|Alamat contoh|\*{6}/);
});

test("berkas asing dicocokkan manual, berkas rusak dijelaskan", async ({ page }) => {
  await page.goto("/app");
  const unggah = (name: string, isi: string) =>
    page.getByLabel("Berkas ekspor pesanan").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(isi) });

  await unggah("catatan.pdf", "%PDF-1.7");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("bukan .xlsx atau .csv");
  await unggah("kasir.csv", "Kode,Barang,Banyaknya,Harga Satuan\nA-1,Tas,2,50.000\nA-1,Tas,1,50.000\nB-2,Topi,4,25.000\n");
  await expect(page.getByRole("heading", { name: "Cocokkan kolom berkasmu" })).toBeVisible();
  await periksaTataLetak(page, "pemetaan");
  await foto(page, "pemetaan");
  await page.getByLabel("Nama produk").selectOption({ index: 2 });
  await page.getByLabel("Kode SKU").selectOption({ index: 1 });
  await page.getByLabel("Harga setelah diskon").selectOption({ index: 4 });
  await page.getByLabel("Jumlah dibeli").selectOption({ index: 3 });
  await page.getByRole("button", { name: "Pakai kolom ini" }).click();
  await expect(page.getByRole("heading", { name: /2 produk siap dihitung/ })).toBeVisible();

  // Data toko sendiri tidak ditimpa diam-diam.
  await page.goto("/app?contoh=1");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Ganti data tokomu?");
  await dialog.getByRole("button", { name: "Batal" }).click();
  await expect(page.getByText("Data tokomu, terhapus sendiri")).toBeVisible();
});
