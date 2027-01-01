"use client";

export const LANGKAH = [
  { id: "unggah", nama: "Unggah", ringkas: "Unggah" },
  { id: "periksa", nama: "Periksa data", ringkas: "Periksa" },
  { id: "margin", nama: "Margin", ringkas: "Margin" },
  { id: "usulan", nama: "Target dan usulan", ringkas: "Usulan" },
  { id: "riwayat", nama: "Riwayat", ringkas: "Riwayat" },
] as const;

export type IdLangkah = (typeof LANGKAH)[number]["id"];

type Props = {
  aktif: IdLangkah;
  /** Langkah selain Unggah baru bisa dibuka setelah ada data. */
  adaData: boolean;
  onPilih: (id: IdLangkah) => void;
};

/** Ponsel: "Langkah 2 dari 5" dan bar. Tablet: label ringkas. Desktop: label penuh. */
export function PenandaLangkah({ aktif, adaData, onPilih }: Props) {
  const ke = LANGKAH.findIndex((l) => l.id === aktif);
  return (
    <nav aria-label="Langkah">
      <p className="-mb-3 flex items-baseline justify-between @tablet:hidden">
        <span className="font-bold">{LANGKAH[ke].nama}</span>
        <span className="text-sm text-muted">
          Langkah {ke + 1} dari {LANGKAH.length}
        </span>
      </p>
      <ol className="relative grid grid-cols-5">
        {LANGKAH.map(({ id, nama, ringkas }) => (
          <li key={id}>
            <button
              type="button"
              data-demo={`langkah-${id}`}
              disabled={id !== "unggah" && !adaData}
              aria-current={id === aktif ? "step" : undefined}
              aria-label={nama}
              onClick={() => onPilih(id)}
              className="flex h-11 w-full items-center justify-center rounded-kecil px-1 font-bold text-muted transition-colors duration-150 hover:text-ink disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:text-muted aria-[current]:text-ink @tablet:h-13"
            >
              <span className="hidden @tablet:inline @desktop:hidden">{ringkas}</span>
              <span className="hidden @desktop:inline">{nama}</span>
            </button>
          </li>
        ))}
        <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1 overflow-hidden rounded-full bg-cream max-@tablet:bottom-5">
          <span
            className="block h-full w-1/5 rounded-full bg-sakura transition-transform duration-420 ease-halus"
            style={{ transform: `translateX(${ke * 100}%)` }}
          />
        </li>
      </ol>
    </nav>
  );
}
