"use client";

import { cn } from "cn";
import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { STATUS_MARGIN, STATUS_USULAN } from "@/lib/label";
import type { MarginResult, Proposal } from "@/lib/tipe";

const WARNA = {
  sehat: "bg-sehat-latar text-sehat",
  bawah: "bg-bawah-latar text-bawah",
  belum: "bg-belum-latar text-belum",
};

const WARNA_STATUS: Record<MarginResult["status"] | Proposal["status"], keyof typeof WARNA> = {
  sehat: "sehat",
  disetujui: "sehat",
  diterapkan: "sehat",
  di_bawah_target: "bawah",
  ditolak: "bawah",
  menunggu: "belum",
  belum_bisa_dihitung: "belum",
  batal: "belum",
};

/** Status selalu ditulis dengan kata, warna hanya memperkuatnya. */
export function Lencana({ status, className }: { status: keyof typeof WARNA_STATUS; className?: string }) {
  const teks = { ...STATUS_MARGIN, ...STATUS_USULAN }[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-0.5 text-sm font-bold whitespace-nowrap",
        WARNA[WARNA_STATUS[status]],
        className,
      )}
    >
      {teks}
    </span>
  );
}

/** Angka yang berhitung sekali saat muncul. Pembaca layar langsung mendapat nilai akhirnya. */
export function AngkaHitung({ nilai, format }: { nilai: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const mulai = performance.now();
    let id = requestAnimationFrame(function jalan(kini) {
      const k = Math.min((kini - mulai) / 700, 1);
      if (ref.current) ref.current.textContent = format(Math.round(nilai * (1 - (1 - k) ** 4)));
      if (k < 1) id = requestAnimationFrame(jalan);
    });
    return () => cancelAnimationFrame(id);
  }, [nilai, format]);
  return (
    <>
      <span className="sr-only">{format(nilai)}</span>
      <span ref={ref} aria-hidden="true" className="angka">
        {format(nilai)}
      </span>
    </>
  );
}

/** Centang yang tergambar, untuk langkah agen dan keputusan. */
export function Centang({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-5 text-sehat", className)}>
      <path
        d="M20 6 9 17l-5-5"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-gambar [stroke-dasharray:1]"
      />
    </svg>
  );
}

export function KepalaLangkah({ judul, teks, aksi }: { judul: ReactNode; teks?: ReactNode; aksi?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="max-w-2xl">
        <h2 className="text-2xl leading-tight @tablet:text-3xl">{judul}</h2>
        {teks && <p className="mt-2 text-muted">{teks}</p>}
      </div>
      {aksi}
    </div>
  );
}

/** Kabar gagal di tempat kejadiannya: apa yang terjadi, lalu apa yang bisa dilakukan. */
export function Galat({ pesan, onCoba, className }: { pesan: string; onCoba?: () => void; className?: string }) {
  return (
    <div
      role="alert"
      className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-kendali bg-bawah-latar px-5 py-4 text-bawah", className)}
    >
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 basis-64 font-bold">{pesan}</p>
      {onCoba && (
        <Button variant="outline" onClick={onCoba}>
          Coba lagi
        </Button>
      )}
    </div>
  );
}

export function Kosong({ judul, teks, aksi }: { judul: string; teks: string; aksi?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-panel bg-cream p-7 @tablet:p-10">
      <h3 className="text-sub">{judul}</h3>
      <p className="max-w-[56ch] text-muted">{teks}</p>
      {aksi && <div className="mt-2 flex flex-wrap gap-3">{aksi}</div>}
    </div>
  );
}

/** Kerangka abu-abu hangat selama data dimuat. */
export function Memuat({ baris = 4, teks }: { baris?: number; teks: string }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{teks}</span>
      {Array.from({ length: baris }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-16 animate-pulse rounded-kendali bg-cream motion-reduce:animate-none" />
      ))}
    </div>
  );
}
