import { cn } from "cn";
import type { CSSProperties } from "react";

type Props = {
  bp: number;
  targetBp: number;
  /** Margin pembanding, digambar sebagai lingkaran kosong di atas batang. */
  pembandingBp?: number;
  /** Ujung kanan skala. Samakan antarbaris supaya panjang batangnya bisa dibandingkan. */
  maksBp?: number;
  className?: string;
};

/** Batang margin dengan garis target. Saat `bp` berubah, batangnya bergerak ke nilai baru. */
export function BatangMargin({ bp, targetBp, pembandingBp, maksBp, className }: Props) {
  const maks = Math.max(maksBp ?? 0, bp, pembandingBp ?? 0, targetBp * 1.35);
  const min = Math.min(0, bp, pembandingBp ?? 0);
  const letak = (nilai: number) => (nilai - min) / (maks - min);
  const [kiri, kanan] = bp >= 0 ? [letak(0), letak(bp)] : [letak(bp), letak(0)];

  return (
    <div aria-hidden="true" className={cn("relative h-3", className)}>
      <div className="absolute inset-0 overflow-hidden rounded-full bg-cream">
        <div
          className={cn(
            "h-full origin-left rounded-full transition-[transform,background-color] duration-420 ease-halus",
            bp >= targetBp ? "bg-sehat" : "bg-sakura",
          )}
          style={{ transform: `translateX(${kiri * 100}%) scaleX(${kanan - kiri})` }}
        />
      </div>
      {pembandingBp !== undefined && (
        <span
          className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-3 border-sakura bg-surface"
          style={{ left: `${letak(pembandingBp) * 100}%` }}
        />
      )}
      <span
        className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-ink"
        style={{ left: `${letak(targetBp) * 100}%` } as CSSProperties}
      />
    </div>
  );
}
