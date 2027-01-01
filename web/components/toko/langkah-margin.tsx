"use client";

import { cn } from "cn";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bacaAngka, bacaPersen } from "@/lib/convert/angka";
import { angka, margin, persen, rupiah } from "@/lib/format";
import { PENYEBAB } from "@/lib/label";
import type { DampakTarif, FeeRule, MarginResult, ProductRow, TarifRequest, Toko } from "@/lib/tipe";
import { AngkaHitung, Galat, KepalaLangkah, Lencana } from "./bagian";
import { BatangMargin } from "./batang-margin";

// Recharts berat dan hanya dipakai di sini, jadi dimuat saat layar Margin dibuka.
const SebaranMargin = dynamic(() => import("./sebaran-margin"), {
  ssr: false,
  loading: () => <div className="h-66 animate-pulse rounded-kendali bg-cream motion-reduce:animate-none" />,
});

const KISI =
  "@tablet:grid-cols-[minmax(0,1.5fr)_6rem_minmax(0,1fr)_2.75rem] @desktop:grid-cols-[minmax(0,1.5fr)_6.5rem_6.5rem_minmax(0,1.3fr)_9.5rem_2.75rem]";

type Props = {
  toko: Pick<Toko, "produk" | "margin" | "tarif" | "biaya_proses" | "batas">;
  dampak?: { jatuh: DampakTarif[]; usulan_batal: number };
  sibuk?: boolean;
  galat?: string;
  onTarif: (tarif: TarifRequest) => void;
  onLanjut: () => void;
  onIsiHpp: () => void;
};

export function LangkahMargin({ toko, dampak, sibuk, galat, onTarif, onLanjut, onIsiHpp }: Props) {
  const target = toko.batas.target_margin_bp;
  const baris = toko.produk
    .map((produk, i) => ({ produk, hasil: toko.margin[i] }))
    .sort((a, b) => (a.hasil.margin_bp ?? Infinity) - (b.hasil.margin_bp ?? Infinity));
  const bawah = baris.filter((b) => b.hasil.status === "di_bawah_target").length;
  const belum = baris.filter((b) => b.hasil.status === "belum_bisa_dihitung").length;

  return (
    <div className="flex flex-col gap-8">
      <KepalaLangkah
        judul={
          bawah ? (
            <>
              <AngkaHitung nilai={bawah} format={angka} /> dari {angka(baris.length - belum)} produk di bawah target {persen(target)}
            </>
          ) : (
            `Semua produk sudah mencapai target ${persen(target)}`
          )
        }
        teks={
          belum > 0 && (
            <>
              {belum} produk belum bisa dihitung karena HPP kosong.{" "}
              <button type="button" onClick={onIsiHpp} className="tautan sentuh inline">
                Isi HPP
              </button>
            </>
          )
        }
        aksi={
          bawah > 0 && (
            <Button data-demo="susun-usulan" onClick={onLanjut}>
              Susun usulan harga
            </Button>
          )
        }
      />

      <div className="grid gap-5 @desktop:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="rounded-panel border border-garis bg-surface p-5 @tablet:p-6">
          <SebaranMargin produk={toko.produk} margin={toko.margin} targetBp={target} />
        </div>
        <FormulirTarif key={JSON.stringify(toko.tarif)} tarif={toko.tarif} biayaProses={toko.biaya_proses} sibuk={sibuk} onSimpan={onTarif} />
      </div>

      {galat && <Galat pesan={galat} />}
      {dampak && <HasilDampak dampak={dampak} target={target} />}

      <div className="rounded-panel border border-garis bg-surface">
        <div
          aria-hidden="true"
          className={cn("hidden gap-x-5 border-b border-garis px-5 py-3 text-sm font-bold text-muted @tablet:grid", KISI)}
        >
          <span>Produk</span>
          <span className="hidden text-right @desktop:block">Harga jual</span>
          <span className="text-right">Laba per unit</span>
          <span>Margin</span>
          <span className="hidden @desktop:block">Status</span>
        </div>
        <ul>
          {baris.map(({ produk, hasil }) => (
            <BarisProduk key={produk.sku} produk={produk} hasil={hasil} target={target} />
          ))}
        </ul>
      </div>
      <p className="text-sm text-muted">
        Penyebab memakai aturan praktis. {Object.values(PENYEBAB).map((p) => `${p.nama}: ${p.aturan}. `)}
        Semua angka dengan asumsi jumlah terjual tetap.
      </p>
    </div>
  );
}

function BarisProduk({ produk, hasil, target }: { produk: ProductRow; hasil: MarginResult; target: number }) {
  const bawah = hasil.status === "di_bawah_target";
  return (
    <li className="border-b border-garis last:border-b-0">
      <details className="group">
        <summary
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors duration-150 hover:bg-paper [&::-webkit-details-marker]:hidden",
            KISI,
          )}
          data-demo={bawah ? "produk-bawah" : undefined}
        >
          <span className="min-w-0">
            <span className="block leading-snug font-bold">{produk.nama}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="break-all">{produk.sku}</span>
              <Lencana status={hasil.status} className={cn("@desktop:hidden", bawah && "animate-denyut")} />
            </span>
          </span>
          <span className="angka hidden text-right @desktop:block">{rupiah(produk.harga_jual)}</span>
          <span className="angka text-right">
            <span className="sr-only">Laba per unit </span>
            {hasil.laba === null ? "Belum ada" : rupiah(hasil.laba)}
          </span>
          <span className="col-span-2 flex items-center gap-4 @tablet:col-span-1">
            {hasil.margin_bp === null ? (
              <span className="text-muted">{hasil.alasan}</span>
            ) : (
              <>
                <BatangMargin bp={hasil.margin_bp} targetBp={target} maksBp={4000} className="flex-1" />
                <span className="angka w-18 text-right font-bold">
                  <AngkaHitung nilai={hasil.margin_bp} format={margin} />
                </span>
              </>
            )}
          </span>
          <span className="hidden @desktop:block">
            <Lencana status={hasil.status} className={cn(bawah && "animate-denyut")} />
          </span>
          <ChevronDown
            aria-hidden="true"
            className="hidden size-5 justify-self-center text-muted transition-transform duration-240 ease-halus group-open:rotate-180 @tablet:block"
          />
        </summary>
        <Rincian produk={produk} hasil={hasil} target={target} />
      </details>
    </li>
  );
}

/** Ke mana harga jual satu unit pergi, dari potongan terbesar sampai laba yang tersisa. */
function Rincian({ produk, hasil, target }: { produk: ProductRow; hasil: MarginResult; target: number }) {
  if (hasil.laba === null) return <p className="px-5 pb-5 text-muted">{hasil.alasan} Isi datanya di langkah Periksa data.</p>;
  const bagian = hasil.rincian.filter((b) => b.rp > 0);
  return (
    <div data-demo="rincian" className="grid gap-x-12 gap-y-6 bg-paper px-5 pt-2 pb-6 @desktop:grid-cols-2">
      <div>
        <p className="font-bold">
          Ke mana {rupiah(hasil.p)} pergi{produk.voucher_unit > 0 && `, setelah voucher ${rupiah(produk.voucher_unit)}`}
        </p>
        <dl className="mt-2">
          {[...bagian, { nama: "Laba", rp: hasil.laba }].map(({ nama, rp }) => {
            const laba = nama === "Laba";
            return (
              <div key={nama} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem] items-center gap-4 py-1.5">
                <dt className={laba ? "font-bold" : "text-muted"}>{nama}</dt>
                <dd aria-hidden="true" className="h-2 overflow-hidden rounded-full">
                  <span
                    className={cn("block h-full origin-left rounded-full", laba ? (rp < 0 ? "bg-sakura" : "bg-sehat") : "bg-taupe")}
                    style={{ transform: `scaleX(${Math.min(Math.abs(rp) / hasil.p, 1)})` }}
                  />
                </dd>
                <dd className={cn("angka text-right", laba && "font-bold")}>{rupiah(rp)}</dd>
              </div>
            );
          })}
        </dl>
      </div>
      <div>
        {hasil.penyebab.length > 0 ? (
          <>
            <p className="font-bold">Penyebab</p>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted">
              {hasil.penyebab.map((p) => (
                <li key={p}>{PENYEBAB[p].aturan}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-muted">Margin produk ini sudah mencapai target {persen(target)}.</p>
        )}
        <p className="mt-3 text-muted">
          {hasil.harga_minimum == null
            ? "Dengan tarif ini tidak ada harga jual yang bisa mencapai target."
            : `Harga jual paling rendah untuk target ini ${rupiah(hasil.harga_minimum)}.`}
        </p>
      </div>
    </div>
  );
}

type IsianTarif = { nama: string; persen: string; batas: string };

function FormulirTarif({
  tarif,
  biayaProses,
  sibuk,
  onSimpan,
}: {
  tarif: FeeRule[];
  biayaProses: number;
  sibuk?: boolean;
  onSimpan: (t: TarifRequest) => void;
}) {
  const id = useId();
  const [isi, setIsi] = useState<IsianTarif[]>(() =>
    tarif.map((t) => ({
      nama: t.nama,
      persen: persen(t.tarif_bp).slice(0, -1),
      batas: t.batas_rp == null ? "" : angka(t.batas_rp),
    })),
  );
  const [proses, setProses] = useState(angka(biayaProses));
  const [galat, setGalat] = useState("");

  const ubah = (i: number, baru: Partial<IsianTarif>) => setIsi(isi.map((t, j) => (j === i ? { ...t, ...baru } : t)));

  function simpan() {
    const baru = isi.map((t) => ({
      nama: t.nama.trim(),
      tarif_bp: bacaPersen(t.persen),
      batas_rp: t.batas.trim() ? bacaAngka(t.batas) : null,
      batasKeliru: !!t.batas.trim() && bacaAngka(t.batas) === null,
    }));
    const biaya = bacaAngka(proses);
    if (biaya === null || baru.some((t) => !t.nama || t.tarif_bp === null || t.batasKeliru)) {
      setGalat("Ada isian yang belum benar. Tarif ditulis seperti 8 atau 6,5, biaya seperti 1.250.");
      return;
    }
    setGalat("");
    onSimpan({
      tarif: baru.map(({ nama, tarif_bp, batas_rp }) => ({ nama, tarif_bp: tarif_bp!, batas_rp })),
      biaya_proses: biaya,
    });
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        simpan();
      }}
      className="flex flex-col gap-4 rounded-panel bg-cream p-5 @tablet:p-6"
    >
      <div>
        <h3 className="text-sub">Tarif toko</h3>
        <p className="text-sm text-muted">Angka bawaan hanya ilustrasi. Sesuaikan dengan tarif tokomu, lalu lihat dampaknya.</p>
      </div>
      <div className="@container flex flex-col gap-5 @min-[26rem]:gap-3">
        {isi.map((t, i) => (
          <div
            key={i}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-2 @min-[26rem]:grid-cols-[minmax(0,1fr)_5rem_6.5rem_2.25rem]"
          >
            <Kolom id={`${id}-nama-${i}`} label="Nama tarif" pertama={i === 0} className="col-span-3 @min-[26rem]:col-span-1">
              <Input id={`${id}-nama-${i}`} value={t.nama} maxLength={60} onChange={(e) => ubah(i, { nama: e.target.value })} className="px-3" />
            </Kolom>
            <Kolom id={`${id}-persen-${i}`} label="Persen" pertama={i === 0}>
              <Input
                id={`${id}-persen-${i}`}
                inputMode="decimal"
                value={t.persen}
                data-demo={`tarif-${i}`}
                onChange={(e) => ubah(i, { persen: e.target.value })}
                className="angka px-3 text-right font-bold"
              />
            </Kolom>
            <Kolom id={`${id}-batas-${i}`} label="Batas Rp" pertama={i === 0}>
              <Input
                id={`${id}-batas-${i}`}
                inputMode="numeric"
                value={t.batas}
                placeholder="Tanpa"
                onChange={(e) => ubah(i, { batas: e.target.value })}
                className="angka px-3 text-right"
              />
            </Kolom>
            <Button
              variant="ghost"
              size="icon"
              className="-ml-1"
              aria-label={`Hapus tarif ${t.nama}`}
              onClick={() => setIsi(isi.filter((_, j) => j !== i))}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
        {isi.length < 10 && (
          <Button variant="ghost" className="-ml-2 self-start px-3" onClick={() => setIsi([...isi, { nama: "", persen: "", batas: "" }])}>
            <Plus aria-hidden="true" />
            Tambah tarif
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Kolom id={`${id}-proses`} label="Biaya proses per pesanan (Rp)" pertama>
          <Input id={`${id}-proses`} inputMode="numeric" value={proses} onChange={(e) => setProses(e.target.value)} className="angka w-32 text-right" />
        </Kolom>
        <Button type="submit" variant="outline" disabled={sibuk} data-demo="periksa-dampak" className="ml-auto">
          {sibuk ? "Menghitung" : "Periksa dampak"}
        </Button>
      </div>
      {galat && (
        <p role="alert" className="text-sm font-bold text-bawah">
          {galat}
        </p>
      )}
    </form>
  );
}

type PropsKolom = { id: string; label: string; pertama: boolean; className?: string; children: ReactNode };

/** Di wadah lebar hanya baris pertama yang memakai label, seperti kepala tabel. */
function Kolom({ id, label, pertama, className, children }: PropsKolom) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <Label htmlFor={id} className={pertama ? undefined : "@min-[26rem]:sr-only"}>
        {label}
      </Label>
      {children}
    </div>
  );
}

function HasilDampak({ dampak, target }: { dampak: NonNullable<Props["dampak"]>; target: number }) {
  return (
    <div role="status" className={cn("animate-masuk rounded-panel p-6", dampak.jatuh.length ? "bg-bawah-latar" : "bg-mint")}>
      <h3 className="text-sub">
        {dampak.jatuh.length
          ? `${angka(dampak.jatuh.length)} produk jatuh di bawah target ${persen(target)}`
          : "Tidak ada produk yang jatuh di bawah target"}
      </h3>
      <ul className="mt-3 grid gap-x-10 @desktop:grid-cols-2">
        {dampak.jatuh.map((d) => (
          <li key={d.sku} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-garis py-2.5">
            <span className="font-bold">{d.nama}</span>
            <span className="angka">
              margin {margin(d.margin_bp_lama)} menjadi <strong className="text-bawah">{margin(d.margin_bp_baru)}</strong>
            </span>
          </li>
        ))}
      </ul>
      {dampak.usulan_batal > 0 && (
        <p className="mt-3">{angka(dampak.usulan_batal)} usulan lama dibatalkan karena dihitung dengan tarif sebelumnya.</p>
      )}
    </div>
  );
}
