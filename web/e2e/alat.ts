import { expect, test as dasar, type Page } from "@playwright/test";

/** Uji gagal bila ada galat konsol, galat hidrasi, atau permintaan jaringan yang gagal, kecuali memang dipancing. */
export const test = dasar.extend<{ bolehGalat: boolean }>({
  bolehGalat: [false, { option: true }],
  page: async ({ page, context, bolehGalat }, pakai, info) => {
    // Batas jalan agen dihitung per IP, jadi tiap uji memakai alamat sendiri.
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `uji-${info.project.name}-${info.testId}-${info.retry}-${Date.now()}` });
    const galat: string[] = [];
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && galat.push(`${m.type()}: ${m.text()}`));
    page.on("pageerror", (e) => galat.push(`halaman: ${e}`));
    page.on("response", (r) => r.status() >= 400 && galat.push(`${r.status()} ${r.url()}`));
    await pakai(page);
    if (!bolehGalat) expect(galat, "konsol dan jaringan harus bersih").toEqual([]);
  },
});

/** Tidak ada gulir mendatar, teks terpotong, teks bertumpuk tombol, atau area sentuh yang terlalu kecil. */
export async function periksaTataLetak(page: Page, nama: string) {
  const temuan = await page.evaluate(() => {
    const lebar = document.documentElement.clientWidth;
    const hasil: string[] = [];
    if (document.documentElement.scrollWidth > lebar) hasil.push(`gulir mendatar ${document.documentElement.scrollWidth} > ${lebar}`);
    const sebut = (e: Element) => `<${e.tagName.toLowerCase()}> "${(e.textContent ?? "").trim().slice(0, 40)}"`;
    const tersembunyi = (e: Element) => e.closest('.sr-only, [inert], [aria-hidden="true"], [hidden], .recharts-wrapper') !== null;

    for (const e of document.querySelectorAll<HTMLElement>("main *, header *, footer *, [role=dialog] *")) {
      if (tersembunyi(e) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const k = e.getBoundingClientRect();
      // Teks khusus pembaca layar berukuran 1 px.
      if (k.width <= 1 || k.height <= 1) continue;
      if (k.right > lebar + 1 || k.left < -1) hasil.push(`keluar layar: ${sebut(e)} ${Math.round(k.left)}..${Math.round(k.right)}`);
      const gaya = getComputedStyle(e);
      const punyaTeks = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (punyaTeks && gaya.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1) hasil.push(`teks terpotong: ${sebut(e)}`);
      if (punyaTeks && Number.parseFloat(gaya.fontSize) < 12) hasil.push(`huruf terlalu kecil: ${sebut(e)} ${gaya.fontSize}`);
      if (e.matches("input, select, textarea") && Number.parseFloat(gaya.fontSize) < 16) hasil.push(`isian memicu perbesaran iOS: ${sebut(e)}`);
      // Tautan di dalam kalimat dikecualikan, sesuai WCAG 2.5.8.
      const kalimat = gaya.display === "inline";
      // Kelas `sentuh` melebarkan daerah ketuk lewat ::after, jadi ikut dihitung.
      const lapisan = e.classList.contains("sentuh") ? Number.parseFloat(getComputedStyle(e, "::after").height) : 0;
      const tinggi = Math.round(Math.max(k.height, lapisan));
      if (e.matches("a, button, summary, input, select") && !kalimat && tinggi < 44) hasil.push(`area sentuh ${tinggi} px: ${sebut(e)}`);
    }
    return [...new Set(hasil)].slice(0, 12);
  });
  expect(temuan, `tata letak ${nama}`).toEqual([]);
}

/** Tangkapan layar untuk diperiksa dengan mata. Hanya dibuat bila diminta lewat FOTO=1. */
export async function foto(page: Page, nama: string) {
  if (!process.env.FOTO) return;
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `test-results/foto/${nama}/${dasar.info().project.name}.png`, fullPage: true });
}
