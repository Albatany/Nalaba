import { cn } from "cn";

/** Tanda Nalaba tanpa kotak, untuk di atas latar halaman. Garisnya mengikuti warna teks. */
export function Logo({ className, gerak = false }: { className?: string; gerak?: boolean }) {
  return (
    <svg viewBox="14 6 37 50" aria-hidden="true" className={cn("h-7 w-auto", className)}>
      <path
        d="M20 49V31L43 49V28"
        pathLength={1}
        className={gerak ? "logo-garis" : undefined}
        fill="none"
        stroke="currentColor"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={43} cy={15} r={6} className={cn("fill-sakura", gerak && "logo-titik")} />
    </svg>
  );
}
