import Link from "next/link";
import { Logo } from "./logo";

export const REPOSITORI = "https://github.com/Albatany/Nalaba";

const KOLOM = [
  {
    judul: "Jelajahi",
    tautan: [
      { href: "/", label: "Beranda" },
      { href: "/app", label: "Toko saya" },
      { href: "/panduan", label: "Panduan" },
    ],
  },
  {
    judul: "Bantuan",
    tautan: [
      { href: "/#cara-kerja", label: "Cara kerja" },
      { href: "/#pertanyaan", label: "Pertanyaan umum" },
      { href: "/#privasi", label: "Privasi data" },
    ],
  },
  {
    judul: "Proyek",
    tautan: [{ href: REPOSITORI, label: "GitHub" }],
    teks: "Tech League 2026",
  },
] as const;

/** Footer lengkap di Beranda, ringkas di halaman lain. Baris hak cipta selalu ada. */
export function Footer({ ringkas = false }: { ringkas?: boolean }) {
  return (
    <footer className="mt-auto border-t border-garis bg-cream pb-[env(safe-area-inset-bottom)]">
      {!ringkas && (
        <div className="wadah grid grid-cols-2 gap-x-6 gap-y-10 pt-14 pb-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col gap-3 md:col-span-1">
            <p className="flex items-center gap-2.5 text-xl font-bold">
              <Logo />
              Nalaba
            </p>
            <p className="max-w-[28ch] text-muted">Jaga untungmu, kamu yang memutuskan.</p>
          </div>
          {KOLOM.map((kolom) => (
            <nav key={kolom.judul} aria-label={kolom.judul}>
              <p className="font-bold">{kolom.judul}</p>
              <ul className="mt-1">
                {"teks" in kolom && <li className="flex min-h-11 items-center text-muted">{kolom.teks}</li>}
                {kolom.tautan.map(({ href, label }) => (
                  <li key={href}>
                    <Link href={href} className="inline-flex min-h-11 items-center text-muted hover:text-ink hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      )}
      <div className="wadah flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-5 text-sm text-muted">
        <p>© Nalaba 2027</p>
        {ringkas && <p>Jaga untungmu, kamu yang memutuskan.</p>}
      </div>
    </footer>
  );
}
