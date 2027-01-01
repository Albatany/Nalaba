import { cn } from "cn";
import { ArrowRight } from "lucide-react";

/** Nilai lama ke nilai baru. Panahnya untuk mata, kata "menjadi" untuk pembaca layar. */
export function Perubahan({ dari, ke, className }: { dari: string; ke: string; className?: string }) {
  return (
    <span className={cn("angka inline-flex flex-wrap items-center gap-x-2", className)}>
      <span className="text-muted">{dari}</span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
      <span className="sr-only">menjadi</span>
      <span className="font-bold">{ke}</span>
    </span>
  );
}
