"use client";

import { cn } from "cn";
import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bacaAngka } from "@/lib/convert/angka";
import { angka, margin, persen, rupiah } from "@/lib/format";
import { ALAT, STRATEGI } from "@/lib/label";
import type { Keputusan, Langkah, Proposal, Run } from "@/lib/tipe";
import { Centang, Galat, KepalaLangkah, Kosong, Lencana } from "./bagian";
import { BatangMargin } from "./batang-margin";
import { Perubahan } from "./perubahan";

const CONTOH = ["margin 15%, naik maksimal 10%", "margin 20%, naik maksimal 8%", "margin 12%, naik maksimal 5%"];
const PENULIS = { gemini: "Gemini", nvidia: "NVIDIA", openrouter: "OpenRouter" };

// Cukup lama untuk melihat batang margin bergerak sebelum kartunya pindah ke riwayat.
const JEDA_PAMIT = 1400;
const LAMA_PERGI = 420;

type Props = {
  tujuan: string;
  run?: Run | null;
  /** Langkah yang sudah tiba selama agen masih bekerja. */
  jejak: Langkah[];
  berjalan: boolean;
  sibuk?: string;
  galat?: string;
  galatUsulan?: { id: string; pesan: string };
  onJalankan: (tujuan: string) => void;
  onPutuskan: (keputusan: Keputusan) => void;
  onRiwayat: () => void;
};

export function LangkahUsulan({ tujuan, run, jejak, berjalan, sibuk, galat, galatUsulan, onJalankan, onPutuskan, onRiwayat }: Props) {
  const isian = useRef<HTMLInputElement>(null);
  const tampilJejak = berjalan ? jejak : (run?.jejak ?? []);

  return (
    <div className="flex flex-col gap-8">
      <KepalaLangkah
        judul="Beri target, lalu tinjau usulannya"
        teks="Agen mencari produk di bawah target dan menyusun harga baru dalam batasmu. Tidak ada harga yang berubah sebelum kamu setujui."
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onJalankan(isian.current!.value.trim());
        }}
        className="flex flex-col gap-3"
      >
        <Label htmlFor="tujuan">Target untuk agen</Label>
        <div className="flex flex-col gap-3 @tablet:flex-row">
          <Input
            ref={isian}
            id="tujuan"
            name="tujuan"
            data-demo="tujuan"
            required
            maxLength={300}
            autoComplete="off"
            defaultValue={tujuan}
            placeholder={`Misalnya: ${CONTOH[0]}`}
            className="h-13 text-lg @tablet:flex-1"
          />
          <Button type="submit" size="lg" data-demo="jalankan" disabled={berjalan}>
            {berjalan ? "Agen bekerja" : "Jalankan agen"}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {CONTOH.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                isian.current!.value = c;
                isian.current!.focus();
              }}
              className="min-h-11 rounded-full bg-cream px-4 text-sm font-bold transition-colors duration-150 hover:bg-belum-latar active:bg-belum-latar"
            >
              {c}
            </button>
          ))}
        </div>
      </form>

      {galat && <Galat pesan={galat} onCoba={() => onJalankan(isian.current!.value.trim())} />}

      {!berjalan && !run ? (
        <Kosong
          judul="Belum ada usulan"
          teks="Tulis targetmu, lalu jalankan agen. Langkah kerjanya tampil satu per satu, dan tiap usulan menunggu keputusanmu."
        />
      ) : (
        <div className="grid items-start gap-x-8 gap-y-8 @desktop:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
          <Jejak jejak={tampilJejak} berjalan={berjalan} run={berjalan ? null : run} />
          {!berjalan && run && (
            <DaftarUsulan key={run.id} run={run} sibuk={sibuk} galat={galatUsulan} onPutuskan={onPutuskan} onRiwayat={onRiwayat} />
          )}
        </div>
      )}
    </div>
  );
}

function Jejak({ jejak, berjalan, run }: { jejak: Langkah[]; berjalan: boolean; run?: Run | null }) {
  return (
    <section aria-label="Jejak agen" className="rounded-panel bg-cream p-5 @tablet:p-6 @desktop:sticky @desktop:top-20" data-demo="jejak">
      <h3 className="text-sub">Yang dikerjakan agen</h3>
      <ol aria-live="polite" className="mt-4 flex flex-col">
        {jejak.map((l, i) => (
          <li key={i} className="grid animate-masuk grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-3 border-t border-garis py-3">
            <Centang className="mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold">{ALAT[l.alat] ?? l.alat}</p>
              {l.masukan && <p className="text-sm break-words text-muted">{l.masukan}</p>}
              <p className="text-sm break-words">{l.hasil}</p>
            </div>
            <p className="angka text-sm text-muted">{detik(l.durasi_ms)}</p>
          </li>
        ))}
        {berjalan && (
          <li data-demo="jejak-akhir" className="flex items-center gap-3 border-t border-garis py-3 text-muted">
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
            Memilih langkah berikutnya
          </li>
        )}
      </ol>
      {run && (
        <div className="border-t border-garis pt-4">
          <p>{run.ringkasan}</p>
          <p className="mt-2 text-sm text-muted">
            {run.penjelasan_oleh === "templat"
              ? "Penjelasan ini ditulis templat, bukan AI. Angkanya tetap dari mesin hitung."
              : `Penjelasan ditulis ${PENULIS[run.penjelasan_oleh]}, angkanya dari mesin hitung.`}
          </p>
        </div>
      )}
    </section>
  );
}

const detik = (ms: number) => (ms < 1 ? "< 1 md" : ms < 1000 ? `${angka(ms)} md` : `${(ms / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} dtk`);

type PropsUsulan = {
  run: Run;
  sibuk?: string;
  galat?: Props["galatUsulan"];
  onPutuskan: Props["onPutuskan"];
  onRiwayat: () => void;
};

function DaftarUsulan({ run, sibuk, galat, onPutuskan, onRiwayat }: PropsUsulan) {
  // Kartu yang baru diputuskan tetap terlihat sebentar, lalu berpindah ke riwayat.
  const [pamit, setPamit] = useState<string[]>(() => run.usulan.filter((u) => u.status !== "menunggu").map((u) => u.id));
  const diputuskan = run.usulan.filter((u) => u.status !== "menunggu" && !pamit.includes(u.id)).map((u) => u.id);
  const kunci = diputuskan.join();
  const judul = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!kunci) return;
    // Tombol yang baru ditekan hilang bersama kartunya. Tanpa ini pengguna keyboard mulai lagi dari atas halaman.
    if (document.activeElement === document.body) judul.current?.focus({ preventScroll: true });
    const id = setTimeout(() => setPamit((p) => [...p, ...kunci.split(",")]), JEDA_PAMIT + LAMA_PERGI);
    return () => clearTimeout(id);
  }, [kunci]);

  const tampil = run.usulan.filter((u) => !pamit.includes(u.id));
  const menunggu = run.usulan.filter((u) => u.status === "menunggu").length;

  return (
    <section aria-label="Usulan" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h3 ref={judul} tabIndex={-1} className="text-sub" aria-live="polite">
          {menunggu
            ? `${angka(menunggu)} usulan menunggu keputusanmu`
            : run.usulan.length
              ? "Semua usulan sudah diputuskan"
              : run.tanpa_usulan.length
                ? "Tidak ada usulan dalam batasmu"
                : "Semua produk sudah mencapai target"}
        </h3>
        <p className="text-sm text-muted">
          Target {persen(run.batas.target_margin_bp)}, naik maksimal {persen(run.batas.maks_naik_bp)}
        </p>
      </div>
      {menunggu > 0 && <p className="text-sm text-muted">Simulasi ini dengan asumsi jumlah terjual tetap.</p>}
      {tampil.map((u) => (
        <KartuUsulan
          key={u.id}
          usulan={u}
          targetBp={run.batas.target_margin_bp}
          sibuk={sibuk === u.id}
          terkunci={!!sibuk}
          galat={galat?.id === u.id ? galat.pesan : undefined}
          onPutuskan={onPutuskan}
        />
      ))}
      {!tampil.length && run.usulan.length > 0 && (
        <div>
          <Button onClick={onRiwayat}>Lihat riwayat</Button>
        </div>
      )}
      {run.tanpa_usulan.length > 0 && (
        <div className="rounded-panel bg-bawah-latar p-5 @tablet:p-6">
          <h4 className="font-bold">Tidak bisa mencapai target dalam batasmu</h4>
          <ul className="mt-3 flex flex-col">
            {run.tanpa_usulan.map((t) => (
              <li key={t.sku} className="border-t border-garis py-3 last:pb-0">
                <p className="font-bold">{t.nama}</p>
                <p>{t.alasan}</p>
                <p className="text-sm">
                  Margin sekarang {margin(t.margin_bp)}, paling tinggi {margin(t.margin_bp_terbaik)} dalam batas itu.
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

type PropsKartu = {
  usulan: Proposal;
  targetBp: number;
  sibuk: boolean;
  terkunci: boolean;
  galat?: string;
  onPutuskan: Props["onPutuskan"];
};

function KartuUsulan({ usulan: u, targetBp, sibuk, terkunci, galat, onPutuskan }: PropsKartu) {
  const [ubah, setUbah] = useState(false);
  const [keliru, setKeliru] = useState("");
  const isian = useRef<HTMLInputElement>(null);
  const diterapkan = u.status === "diterapkan";
  const menunggu = u.status === "menunggu";
  const diskonLama = u.harga_awal_lama - u.harga_jual_lama;

  const putuskan = (aksi: Keputusan["aksi"], harga: number | null = null) =>
    onPutuskan({ id: u.id, aksi, harga_jual_baru: harga });

  function kirimHarga() {
    const harga = bacaAngka(isian.current!.value);
    if (!harga) return setKeliru("Tulis harga dalam rupiah, misalnya 52.600.");
    setKeliru("");
    putuskan("ubah", harga);
  }

  return (
    <article
      data-demo="kartu-usulan"
      className={cn(
        "flex flex-col gap-4 rounded-panel border border-garis bg-surface p-5 transition-opacity duration-240 @tablet:p-6",
        u.status === "ditolak" && "opacity-55",
        !menunggu && "kartu-pergi",
      )}
      style={menunggu ? undefined : { animationDelay: `${JEDA_PAMIT}ms` }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h4 className="text-lg leading-snug font-bold">{u.nama}</h4>
          <p className="text-sm break-all text-muted">{u.sku}</p>
        </div>
        {!menunggu && <Lencana status={u.status} className="animate-masuk" />}
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 @tablet:gap-x-6">
        <dt className="text-muted">Harga jual</dt>
        <dd className="flex flex-wrap gap-x-3">
          <Perubahan dari={rupiah(u.harga_jual_lama)} ke={rupiah(u.harga_jual_baru)} />
          <span className="text-muted">
            {u.naik_bp < 0 ? "turun" : "naik"} {persen(Math.abs(u.naik_bp))}
          </span>
        </dd>
        {u.harga_awal_baru !== u.harga_awal_lama && (
          <>
            <dt className="text-muted">Harga awal</dt>
            <dd>
              <Perubahan dari={rupiah(u.harga_awal_lama)} ke={rupiah(u.harga_awal_baru)} />
            </dd>
          </>
        )}
        {u.diskon_baru !== diskonLama && (
          <>
            <dt className="text-muted">Diskon</dt>
            <dd>
              <Perubahan dari={rupiah(diskonLama)} ke={rupiah(u.diskon_baru)} />
            </dd>
          </>
        )}
      </dl>

      <div className="flex flex-col gap-3">
        <p className="flex items-baseline justify-between gap-4">
          <span className="text-muted">Margin</span>
          <Perubahan dari={margin(u.margin_bp_lama)} ke={margin(u.margin_bp_baru)} />
        </p>
        <BatangMargin
          bp={diterapkan ? u.margin_bp_baru : u.margin_bp_lama}
          pembandingBp={diterapkan ? u.margin_bp_lama : u.margin_bp_baru}
          targetBp={targetBp}
          maksBp={2000}
        />
      </div>

      <p className="text-muted">{u.alasan}</p>

      {u.pembanding.length > 0 && (
        <details className="group text-sm">
          <summary className="tautan inline-flex min-h-11 items-center [&::-webkit-details-marker]:hidden">Bandingkan strategi</summary>
          <ul className="flex flex-col">
            {u.pembanding.map((s) => (
              <li key={s.strategi} className="flex flex-col gap-x-6 border-t border-garis py-2.5 @tablet:flex-row">
                <strong className="w-40 shrink-0">{STRATEGI[s.strategi]}</strong>
                <span>
                  {s.memenuhi ? `${rupiah(s.harga_jual_baru)}, margin ${margin(s.margin_bp_baru)}. Strategi ini dipilih.` : s.alasan}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {galat && <Galat pesan={galat} />}

      {menunggu && !ubah && (
        <div className="flex flex-wrap gap-2 @tablet:gap-3">
          <Button data-demo="setujui" disabled={terkunci} onClick={() => putuskan("setujui")} aria-label={`Setujui usulan ${u.nama}`}>
            {sibuk ? "Menerapkan" : "Setujui"}
          </Button>
          <Button variant="outline" disabled={terkunci} onClick={() => setUbah(true)} aria-label={`Ubah harga ${u.nama}`}>
            Ubah
          </Button>
          <Button variant="ghost" disabled={terkunci} onClick={() => putuskan("tolak")} aria-label={`Tolak usulan ${u.nama}`}>
            Tolak
          </Button>
        </div>
      )}
      {menunggu && ubah && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            kirimHarga();
          }}
          className="flex animate-masuk flex-wrap items-end gap-3"
        >
          <div className="flex min-w-40 flex-1 flex-col gap-2">
            <Label htmlFor={`harga-${u.id}`}>Harga jual yang kamu mau (Rp)</Label>
            <Input
              ref={isian}
              id={`harga-${u.id}`}
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              defaultValue={angka(u.harga_jual_baru)}
              aria-invalid={keliru ? true : undefined}
              aria-describedby={`bantuan-${u.id}`}
              className="angka font-bold"
            />
          </div>
          <Button type="submit" disabled={terkunci}>
            {sibuk ? "Menghitung" : "Hitung dan setujui"}
          </Button>
          <Button variant="ghost" disabled={terkunci} onClick={() => setUbah(false)}>
            Batal
          </Button>
          <p id={`bantuan-${u.id}`} className={cn("basis-full text-sm", keliru ? "font-bold text-bawah" : "text-muted")}>
            {keliru || "Marginnya dihitung ulang sebelum harga ini diterapkan."}
          </p>
        </form>
      )}
    </article>
  );
}
