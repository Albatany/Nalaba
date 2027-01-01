"use client";

import { cn } from "cn";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { animate } from "motion/mini";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TAUTAN_CONTOH } from "@/components/kerangka/header";
import { LangkahMargin } from "@/components/toko/langkah-margin";
import { LangkahPeriksa } from "@/components/toko/langkah-periksa";
import { LangkahRiwayat } from "@/components/toko/langkah-riwayat";
import { LangkahUnggah } from "@/components/toko/langkah-unggah";
import { LangkahUsulan } from "@/components/toko/langkah-usulan";
import { PenandaLangkah } from "@/components/toko/penanda-langkah";
import { Button } from "@/components/ui/button";
import { ADEGAN, PRODUK_DEMO, RINGKASAN_DEMO, setujui, TOKO_DEMO, type Alat, type Keadaan } from "./adegan";
import { Pemutar } from "./pemutar";

const HALUS = [0.22, 1, 0.36, 1] as const;
const TINGGI_HEADER = 64;
/** Bagian panggung yang harus terlihat supaya demo berjalan. */
const AMBANG_TAMPAK = 0.35;

function useMedia(kueri: string) {
  return useSyncExternalStore(
    (kabari) => {
      const m = matchMedia(kueri);
      m.addEventListener("change", kabari);
      return () => m.removeEventListener("change", kabari);
    },
    () => matchMedia(kueri).matches,
    () => false,
  );
}

const cari = (panggung: HTMLElement | null, sasaran: string) =>
  panggung?.querySelector<HTMLElement>(`[data-demo="${sasaran}"]`) ?? null;

export function DemoPanduan() {
  const [ke, setKe] = useState(0);
  // Naik tiap kali adegan dipilih sendiri, supaya isi panggung dimulai dari awal lagi.
  const [putaran, setPutaran] = useState(0);
  const [keadaan, setKeadaan] = useState<Keadaan>(ADEGAN[0].awal);
  const [putar, setPutar] = useState(true);
  const [selesai, setSelesai] = useState(false);
  const [tampak, setTampak] = useState(false);

  const diam = useMedia("(prefers-reduced-motion: reduce)");
  const sentuh = useMedia("(pointer: coarse)");

  const panggung = useRef<HTMLDivElement>(null);
  const layar = useRef<HTMLDivElement>(null);
  const penunjuk = useRef<HTMLDivElement>(null);
  const riak = useRef<HTMLSpanElement>(null);
  const pemutar = useRef<Pemutar | null>(null);
  const sasaran = useRef<string | null>(null);

  const jalan = putar && tampak && !diam;

  /** Letak tengah sasaran di dalam panggung, dihitung dari posisi aslinya di layar. */
  const letak = useCallback((nama: string) => {
    const el = cari(panggung.current, nama);
    if (!el || !panggung.current) return null;
    const a = el.getBoundingClientRect();
    const p = panggung.current.getBoundingClientRect();
    return { x: a.left - p.left + Math.min(a.width / 2, 220), y: a.top - p.top + Math.min(a.height / 2, 90) };
  }, []);

  const pasang = useCallback(
    (nama: string) => {
      const di = letak(nama);
      if (di && penunjuk.current) penunjuk.current.style.transform = `translate(${di.x}px, ${di.y}px)`;
    },
    [letak],
  );

  const gulir = useCallback((nama: string, halus: boolean) => {
    const el = cari(panggung.current, nama);
    const l = layar.current;
    if (!el || !l) return false;
    const a = el.getBoundingClientRect();
    const b = l.getBoundingClientRect();
    if (a.top >= b.top + 12 && a.bottom <= b.bottom - 12) return false;
    const atas = l.scrollTop + a.top - b.top - Math.max((b.height - a.height) / 2, 24);
    const tujuan = Math.max(0, Math.min(atas, l.scrollHeight - l.clientHeight));
    if (Math.abs(tujuan - l.scrollTop) < 8) return false;
    l.scrollTo({ top: tujuan, behavior: halus ? "smooth" : "instant" });
    return true;
  }, []);

  // Jalankan adegan yang sedang dipilih.
  useEffect(() => {
    if (diam) return;
    const kendali = new AbortController();
    const p = new Pemutar(kendali.signal);
    pemutar.current = p;

    async function tungguAda(nama: string) {
      for (let i = 0; i < 40 && !cari(panggung.current, nama); i++) await p.tunggu(50);
      return cari(panggung.current, nama);
    }

    const alat: Alat = {
      tunggu: (ms) => p.tunggu(ms),
      ubah: (baru) => setKeadaan((k) => ({ ...k, ...(typeof baru === "function" ? baru(k) : baru) })),
      async tunjuk(nama) {
        if (!(await tungguAda(nama))) return;
        if (gulir(nama, true)) await p.tunggu(480);
        const di = letak(nama);
        if (!di || !penunjuk.current) return;
        sasaran.current = nama;
        await p.gerakkan(penunjuk.current, { transform: `translate(${di.x}px, ${di.y}px)` }, { duration: 0.72, ease: HALUS });
      },
      async ikuti(nama) {
        if (gulir(nama, true)) await p.tunggu(320);
      },
      async klik(nama) {
        await alat.tunjuk(nama);
        await p.tunggu(160);
        if (riak.current) animate(riak.current, { opacity: [0.55, 0], transform: ["scale(0.3)", "scale(1.5)"] }, { duration: 0.42 });
        cari(panggung.current, nama)?.click();
        await p.tunggu(240);
      },
      async ketik(nama, teks) {
        await alat.klik(nama);
        const isian = cari(panggung.current, nama) as HTMLInputElement | null;
        for (let i = 1; isian && i <= teks.length; i++) {
          isian.value = teks.slice(0, i);
          isian.dispatchEvent(new Event("input", { bubbles: true }));
          await p.tunggu(58);
        }
      },
    };

    ADEGAN[ke]
      .jalan(alat)
      .then(() => {
        kendali.signal.throwIfAborted();
        if (ke + 1 < ADEGAN.length) setKe(ke + 1);
        else {
          setPutar(false);
          setSelesai(true);
        }
      })
      .catch((e) => {
        if (!kendali.signal.aborted) throw e;
      });

    return () => {
      kendali.abort();
      p.bubar();
    };
  }, [ke, putaran, diam, gulir, letak]);

  useEffect(() => {
    pemutar.current?.setel(jalan);
  }, [jalan, ke, putaran]);

  // Langkah baru selalu dibaca dari atas.
  useEffect(() => {
    layar.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [keadaan.langkah, putaran]);

  // Di ponsel daftar adegan ada di bawah panggung. Tanpa ini adegan yang dipilih berjalan di luar layar.
  useEffect(() => {
    if (!putaran) return;
    const ke = (cukup: number, behavior: ScrollBehavior) => {
      if (!panggung.current) return;
      const { top, bottom, height } = panggung.current.getBoundingClientRect();
      const terlihat = (Math.min(bottom, innerHeight) - Math.max(top, TINGGI_HEADER)) / height;
      if (terlihat < cukup) window.scrollTo({ top: scrollY + top - TINGGI_HEADER - 16, behavior });
    };
    ke(0.98, diam ? "instant" : "smooth");
    // Gulir halus bisa dibatalkan peramban. Bila panggung masih di luar layar, langsung ke sana.
    const id = setTimeout(() => ke(AMBANG_TAMPAK, "instant"), 900);
    return () => clearTimeout(id);
  }, [putaran, diam]);

  // Berhenti saat panggung tidak terlihat atau tabnya tidak aktif.
  useEffect(() => {
    let diLayar = false;
    const kabari = () => setTampak(diLayar && document.visibilityState === "visible");
    const pengamat = new IntersectionObserver(
      (catatan) => {
        // Peramban bisa mengirim beberapa laporan sekaligus, dan yang berlaku hanya yang terakhir.
        diLayar = catatan[catatan.length - 1].isIntersecting;
        kabari();
      },
      { threshold: AMBANG_TAMPAK },
    );
    pengamat.observe(panggung.current!);
    document.addEventListener("visibilitychange", kabari);
    return () => {
      pengamat.disconnect();
      document.removeEventListener("visibilitychange", kabari);
    };
  }, []);

  // Pointer tetap menempel pada sasarannya saat ukuran layar berubah.
  useEffect(() => {
    const pengamat = new ResizeObserver(() => sasaran.current && pasang(sasaran.current));
    pengamat.observe(panggung.current!);
    return () => pengamat.disconnect();
  }, [pasang]);

  // Gerak minimal: adegan tampil diam, sasarannya disorot dan pointer langsung berada di sana.
  const { diam: adeganDiam } = ADEGAN[ke];
  useEffect(() => {
    if (!diam) return;
    const nama = adeganDiam.sorot;
    const id = setTimeout(() => {
      gulir(nama, false);
      sasaran.current = nama;
      pasang(nama);
      cari(panggung.current, nama)?.setAttribute("data-sorot", "");
    }, 60);
    const isi = panggung.current;
    return () => {
      clearTimeout(id);
      isi?.querySelectorAll("[data-sorot]").forEach((e) => e.removeAttribute("data-sorot"));
    };
  }, [diam, adeganDiam, gulir, pasang]);

  function pilih(i: number) {
    setKe(i);
    setPutaran((n) => n + 1);
    setKeadaan(ADEGAN[i].awal);
    setSelesai(false);
    setPutar(true);
  }

  const tampil = diam ? adeganDiam.keadaan : keadaan;
  const kunciIsi = diam ? `diam-${ke}` : putaran;

  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="order-2 flex flex-col gap-4 lg:order-1">
        <h2 className="text-sub">Tujuh adegan</h2>
        <ol className="flex flex-col border-t border-garis">
          {ADEGAN.map((a, i) => (
            <li key={a.judul} className="border-b border-garis">
              <button
                type="button"
                aria-current={i === ke ? "step" : undefined}
                onClick={() => pilih(i)}
                className="group flex min-h-13 w-full items-center gap-3 text-left text-muted transition-colors duration-150 hover:text-ink aria-[current]:font-bold aria-[current]:text-ink"
              >
                <span className="angka flex size-7 shrink-0 items-center justify-center rounded-full bg-cream text-sm font-bold text-ink group-aria-[current]:bg-primary group-aria-[current]:text-on-primary">
                  {i + 1}
                </span>
                {a.judul}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="order-1 flex min-w-0 flex-col gap-4 lg:order-2">
        <div
          ref={panggung}
          className="relative h-[min(36rem,70dvh)] min-h-104 overflow-hidden rounded-panel border border-garis-isian bg-paper shadow-angkat"
        >
          {/* Isi panggung hanya untuk dilihat. Keterangan di bawahnya menjelaskan hal yang sama dengan kata-kata. */}
          <div ref={layar} inert aria-hidden="true" className="@container h-full overflow-hidden [overflow-anchor:none] px-4 py-4 sm:px-6 sm:py-5">
            <Isi key={kunciIsi} keadaan={tampil} setKeadaan={setKeadaan} />
          </div>
          <div ref={penunjuk} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 will-change-transform" style={{ transform: "translate(50%, 260px)" }}>
            <span ref={riak} className="absolute -top-8 -left-8 size-16 rounded-full bg-sakura opacity-0" />
            {sentuh ? (
              <span className="absolute -top-5.5 -left-5.5 size-11 rounded-full border-2 border-on-primary bg-sakura/55 shadow-angkat" />
            ) : (
              <svg viewBox="-2 -2 34 46" className="relative -top-0.5 -left-0.5 h-10 w-auto drop-shadow-md">
                <path d="M0 0V34L9 26L15 40L22 37L16 24H28Z" className="fill-pointer stroke-on-primary" strokeWidth={2.5} strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </div>

        <p aria-live="polite" className="min-h-14 text-lg">
          <strong>
            {ke + 1}. {ADEGAN[ke].judul}.
          </strong>{" "}
          {ADEGAN[ke].keterangan}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Adegan sebelumnya" disabled={ke === 0} onClick={() => pilih(ke - 1)}>
            <SkipBack aria-hidden="true" />
          </Button>
          {!diam && (
            <Button variant="outline" className="w-36" onClick={() => (selesai ? pilih(0) : setPutar(!putar))}>
              {selesai ? <RotateCcw aria-hidden="true" /> : putar ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {selesai ? "Putar ulang" : putar ? "Jeda" : "Putar"}
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            aria-label="Adegan berikutnya"
            disabled={ke === ADEGAN.length - 1}
            onClick={() => pilih(ke + 1)}
          >
            <SkipForward aria-hidden="true" />
          </Button>
          <Button asChild className={cn("w-full sm:ml-auto sm:w-auto", selesai && "animate-denyut")}>
            <Link href={TAUTAN_CONTOH}>Coba sekarang</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Toko tiruan: komponen yang sama dengan halaman Toko saya, tanpa jaringan. */
function Isi({ keadaan: k, setKeadaan }: { keadaan: Keadaan; setKeadaan: (f: (k: Keadaan) => Keadaan) => void }) {
  const ubah = (baru: Partial<Keadaan>) => setKeadaan((lama) => ({ ...lama, ...baru }));
  const abaikan = () => {};
  return (
    <div className="flex flex-col gap-6">
      <PenandaLangkah aktif={k.langkah} adaData={k.langkah !== "unggah"} onPilih={(langkah) => ubah({ langkah })} />
      <div key={k.langkah} className="animate-masuk">
        {k.langkah === "unggah" && <LangkahUnggah sibuk={k.sibuk} onBerkas={abaikan} onContoh={abaikan} />}
        {k.langkah === "periksa" && (
          <LangkahPeriksa produk={PRODUK_DEMO} ringkasan={RINGKASAN_DEMO} onSimpan={() => ubah({ langkah: "margin" })} />
        )}
        {k.langkah === "margin" && (
          <LangkahMargin toko={TOKO_DEMO} onTarif={abaikan} onLanjut={() => ubah({ langkah: "usulan" })} onIsiHpp={abaikan} />
        )}
        {k.langkah === "usulan" && (
          <LangkahUsulan
            tujuan={k.tujuan}
            run={k.run}
            jejak={k.jejak}
            berjalan={k.berjalan}
            onJalankan={(tujuan) => ubah({ tujuan, berjalan: true, jejak: [] })}
            onPutuskan={({ id }) => setKeadaan((lama) => ({ ...lama, ...setujui(lama, id) }))}
            onRiwayat={abaikan}
          />
        )}
        {k.langkah === "riwayat" && <LangkahRiwayat riwayat={k.riwayat} onMuatUlang={abaikan} onHapus={abaikan} onUsulan={abaikan} />}
      </div>
    </div>
  );
}
