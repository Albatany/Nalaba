import { expect } from "@playwright/test";
import { foto, periksaTataLetak, test } from "./alat";

const ADEGAN = ["Masuk ke Toko saya", "Periksa data dan isi HPP", "Baca marginnya", "Beri target", "Agen bekerja", "Tinjau, lalu setujui", "Lihat riwayat"];

test("Beranda lengkap dan rapi", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jaga untungmu, kamu yang memutuskan.");
  for (const judul of ["Cara kerja", "Yang bisa dilakukan Nalaba", "Contoh hasil", "Siapa mengerjakan apa", "Beri target ke agen", "Pertanyaan umum", "Coba tanpa akun"])
    await expect(page.getByRole("heading", { level: 2, name: judul })).toBeVisible();
  await expect(page.getByText("© Nalaba 2027")).toBeVisible();

  // Judul, kalimat, dan tombol utama terlihat tanpa menggulir.
  await expect(page.getByRole("button", { name: "Coba sekarang" })).toBeInViewport();
  const gagalMuat = await page.evaluate(async () => {
    for (const g of document.images) g.loading = "eager";
    await Promise.all([...document.images].map((g) => g.decode().catch(() => {})));
    return [...document.images].filter((g) => !g.naturalWidth).map((g) => g.src);
  });
  expect(gagalMuat).toEqual([]);
  await page.getByText("Siapa yang menghitung angkanya?").click();
  await expect(page.getByText("Kode biasa, bukan AI.")).toBeVisible();
  await periksaTataLetak(page, "Beranda");
  await foto(page, "beranda");
});

test("menu, tautan lompat, dan perpindahan halaman", async ({ page, viewport, browserName }) => {
  await page.goto("/");
  if (browserName === "chromium") {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Langsung ke isi" })).toBeFocused();
  }
  const ponsel = viewport!.width < 640;
  if (ponsel) {
    await page.getByRole("button", { name: "Buka menu" }).click();
    await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
    await page.waitForTimeout(300);
    await periksaTataLetak(page, "menu ponsel");
  }
  await page.getByRole("navigation", { name: "Menu utama" }).getByRole("link", { name: "Panduan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lihat Nalaba bekerja" })).toBeVisible();
  await expect(page).toHaveTitle("Panduan | Nalaba");
  if (!ponsel) await expect(page.getByRole("link", { name: "Panduan", exact: true }).first()).toHaveAttribute("aria-current", "page");
});

test("demo Panduan berjalan, bisa dijeda, dan berpindah adegan", async ({ page }) => {
  const panggilan: string[] = [];
  page.on("request", (r) => r.url().includes("/api/") && panggilan.push(r.url()));
  await page.goto("/panduan");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await periksaTataLetak(page, "Panduan");
  const keterangan = page.locator("p[aria-live=polite]");
  const panggung = page.locator("[inert]").first();
  await panggung.scrollIntoViewIfNeeded();
  await expect(keterangan).toContainText(ADEGAN[0]);

  // Adegan pertama selesai sendiri dan pindah ke adegan kedua.
  await expect(keterangan).toContainText(ADEGAN[1], { timeout: 15_000 });
  await page.getByRole("button", { name: "Jeda" }).click();
  const pointer = () => page.locator(".will-change-transform").getAttribute("style");
  await page.waitForTimeout(300);
  const diam = await pointer();
  await page.waitForTimeout(900);
  expect(await pointer()).toBe(diam);

  for (const [i, judul] of ADEGAN.entries()) {
    await page.getByRole("button", { name: `${i + 1} ${judul}` }).click();
    await expect(keterangan).toContainText(judul);
  }
  await page.getByRole("button", { name: `6 ${ADEGAN[5]}` }).click();
  await expect(panggung.getByText("Diterapkan")).toBeVisible({ timeout: 15_000 });
  await foto(page, "panduan");
  await expect(keterangan).toContainText(ADEGAN[6], { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Putar ulang" })).toBeVisible({ timeout: 15_000 });
  expect(panggilan, "demo tidak memanggil API").toEqual([]);
  await page.getByRole("link", { name: "Coba sekarang" }).click();
  await expect(page.getByRole("heading", { name: /produk di bawah target/ })).toBeVisible();
});

test("demo tetap berjalan bila laporan hilang dan muncul datang sekaligus", async ({ page }) => {
  await page.addInitScript(() => {
    const Asli = window.IntersectionObserver;
    window.IntersectionObserver = class extends Asli {
      constructor(kabari: IntersectionObserverCallback, opsi?: IntersectionObserverInit) {
        const usang = { isIntersecting: false } as IntersectionObserverEntry;
        super((catatan, pengamat) => kabari([usang, ...catatan], pengamat), opsi);
      }
    };
  });
  await page.goto("/panduan");
  await page.locator("[inert]").first().scrollIntoViewIfNeeded();
  await expect(page.locator("p[aria-live=polite]")).toContainText(ADEGAN[1], { timeout: 15_000 });
});

test("gerak minimal: demo diam dengan sasaran disorot", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/panduan");
  await expect(page.getByRole("button", { name: "Jeda" })).toHaveCount(0);
  for (const judul of ADEGAN.slice(1)) {
    await page.getByRole("button", { name: "Adegan berikutnya" }).click();
    await expect(page.locator("p[aria-live=polite]")).toContainText(judul);
    await expect(page.locator("[data-sorot]")).toHaveCount(1);
  }
  await page.goto("/");
  expect(await page.locator("picture img").evaluate((g: HTMLImageElement) => g.currentSrc)).toMatch(/hero\.svg$/);
});

test.describe("galat yang disengaja", () => {
  test.use({ bolehGalat: true });

  test("alamat yang tidak ada dijelaskan", async ({ page }) => {
    const jawab = await page.goto("/tidak-ada");
    expect(jawab?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Halaman ini tidak ada");
    await periksaTataLetak(page, "404");
    await page.getByRole("link", { name: "Buka Toko saya" }).click();
    await expect(page.getByRole("heading", { name: "Unggah ekspor pesanan Shopee" })).toBeVisible();
  });

  test("tampilan yang gagal digambar bisa dicoba lagi", async ({ page }) => {
    await page.route("**/api/import", (r) => r.fulfill({ json: { produk: null } }));
    await page.goto("/app?contoh=1");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Halaman ini gagal ditampilkan");
    await periksaTataLetak(page, "galat halaman");
    await page.unroute("**/api/import");
    await page.getByRole("button", { name: "Coba lagi" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Toko saya");
  });
});
