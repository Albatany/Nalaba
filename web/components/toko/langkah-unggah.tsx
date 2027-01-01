"use client";

import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { WAJIB_MANUAL, type KolomEkspor, type LembarAsing, type PetaEkspor } from "@/lib/convert/kolom";
import { Galat, KepalaLangkah } from "./bagian";

type Props = {
  sibuk?: "berkas" | "contoh";
  galat?: string;
  onBerkas: (berkas: File) => void;
  onContoh: () => void;
};

export function LangkahUnggah({ sibuk, galat, onBerkas, onContoh }: Props) {
  const isian = useRef<HTMLInputElement>(null);
  const [diseret, setDiseret] = useState(false);

  return (
    <div className="grid gap-x-12 gap-y-10 @desktop:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDiseret(true);
          }}
          onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDiseret(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDiseret(false);
            const berkas = e.dataTransfer.files[0];
            if (berkas) onBerkas(berkas);
          }}
          className={cn(
            "flex flex-col items-start gap-5 rounded-panel border-2 border-dashed border-garis-isian bg-surface p-6 transition-[transform,background-color,border-color] duration-240 ease-halus @tablet:flex-row @tablet:items-center @tablet:gap-8 @tablet:p-8",
            diseret && "scale-[1.02] border-solid border-sakura bg-bawah-latar",
          )}
        >
          <img src="/brand/langkah-1-impor.svg" alt="" width={400} height={300} className="h-auto w-36 rounded-kendali @tablet:w-52" />
          <div>
            <h2 className="text-2xl leading-tight">Unggah ekspor pesanan Shopee</h2>
            <p className="mt-2 mb-5 text-muted">Seret berkasnya ke sini, atau pilih dari perangkatmu. Format .xlsx atau .csv, paling besar 15 MB.</p>
            <input
              ref={isian}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr-only"
              tabIndex={-1}
              aria-label="Berkas ekspor pesanan"
              onChange={(e) => {
                const berkas = e.target.files?.[0];
                e.target.value = "";
                if (berkas) onBerkas(berkas);
              }}
            />
            <Button data-demo="pilih-berkas" disabled={!!sibuk} onClick={() => isian.current?.click()}>
              {sibuk === "berkas" ? "Membaca berkas" : "Pilih berkas"}
            </Button>
          </div>
        </div>
        {galat && <Galat pesan={galat} />}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-panel bg-cream px-6 py-5">
          <p className="min-w-0 flex-1 basis-56">
            <strong>Belum punya berkasnya?</strong> Pakai toko contoh berisi 12 produk sintetis.
          </p>
          <Button variant="outline" data-demo="data-contoh" disabled={!!sibuk} onClick={onContoh}>
            {sibuk === "contoh" ? "Memuat data contoh" : "Coba data contoh"}
          </Button>
        </div>
        <p className="flex flex-wrap gap-x-7">
          <a href="/templat-nalaba.xlsx" download className="tautan inline-flex min-h-11 items-center">
            Unduh templat isian
          </a>
          <a href="/contoh-ekspor-shopee.xlsx" download className="tautan inline-flex min-h-11 items-center">
            Unduh contoh ekspor
          </a>
        </p>
      </div>

      <div className="flex flex-col gap-8">
        <div>
          <h3 className="text-sub">Mengambil ekspor dari Shopee</h3>
          <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-muted marker:font-bold marker:text-ink">
            <li>Buka Seller Centre, lalu menu Pesanan Saya.</li>
            <li>Pilih rentang tanggal, sebaiknya satu bulan.</li>
            <li>Tekan Ekspor, lalu unduh berkasnya.</li>
          </ol>
        </div>
        <div>
          <h3 className="text-sub">Yang terjadi dengan datamu</h3>
          <p className="mt-3 text-muted">
            Berkas dibaca di perangkat ini. Nama, telepon, dan alamat pembeli tidak pernah dikirim. Ringkasan per produk terhapus
            dalam 48 jam. Kalimat target dan angka ringkas tanpa nama produk diproses layanan AI pihak ketiga: Google, NVIDIA,
            atau OpenRouter.
          </p>
        </div>
      </div>
    </div>
  );
}

const ISIAN: { kolom: KolomEkspor; label: string }[] = [
  { kolom: "nama", label: "Nama produk" },
  { kolom: "sku", label: "Kode SKU" },
  { kolom: "harga_jual", label: "Harga setelah diskon" },
  { kolom: "jumlah", label: "Jumlah dibeli" },
  { kolom: "pesanan", label: "Nomor pesanan" },
  { kolom: "status", label: "Status pesanan" },
  { kolom: "harga_awal", label: "Harga awal" },
  { kolom: "voucher", label: "Voucher ditanggung penjual" },
  { kolom: "retur", label: "Jumlah dikembalikan" },
];

/** Muncul bila judul kolom berkas tidak dikenali. */
export function PemetaanManual({
  lembar,
  onPakai,
  onBatal,
}: {
  lembar: LembarAsing;
  onPakai: (peta: PetaEkspor) => void;
  onBatal: () => void;
}) {
  const contoh = lembar.baris[0] ?? [];
  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        const isi = [...new FormData(e.currentTarget)].filter(([, v]) => v !== "").map(([k, v]) => [k, Number(v)]);
        onPakai(Object.fromEntries(isi));
      }}
    >
      <KepalaLangkah
        judul="Cocokkan kolom berkasmu"
        teks="Judul kolomnya belum kami kenali. Pilih kolom yang sesuai, atau isi templat Nalaba. Kolom lain di berkasmu tidak akan dibaca."
      />
      <div className="grid gap-x-6 gap-y-5 @tablet:grid-cols-2 @desktop:grid-cols-3">
        {ISIAN.map(({ kolom, label }) => {
          const wajib = WAJIB_MANUAL.includes(kolom);
          return (
            <div key={kolom} className="flex flex-col gap-2">
              <Label htmlFor={`peta-${kolom}`}>
                {label} {!wajib && <span className="font-normal text-muted">(boleh kosong)</span>}
              </Label>
              <div className="relative">
                <select
                  id={`peta-${kolom}`}
                  name={kolom}
                  required={wajib}
                  defaultValue={lembar.peta[kolom] ?? ""}
                  className="h-11 w-full appearance-none rounded-kendali border border-garis-isian bg-surface pr-10 pl-3.5 text-base text-ellipsis text-ink hover:border-ink"
                >
                  <option value="">{wajib ? "Pilih kolom" : "Tidak ada"}</option>
                  {lembar.judul.map(
                    (judul, i) =>
                      judul && (
                        <option key={i} value={i}>
                          {judul}
                          {contoh[i] ? `, misalnya ${String(contoh[i]).slice(0, 24)}` : ""}
                        </option>
                      ),
                  )}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3.5 my-auto size-4 text-muted" />
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Pakai kolom ini</Button>
        <Button variant="outline" onClick={onBatal}>
          Pilih berkas lain
        </Button>
      </div>
    </form>
  );
}
