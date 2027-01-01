"use client";

import { cn } from "cn";
import { useRef, useState, type ClipboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bacaAngka } from "@/lib/convert/angka";
import type { HasilKonversi, Masalah } from "@/lib/convert/konversi";
import { angka, rupiah } from "@/lib/format";
import type { BiayaProduk, ProductRow } from "@/lib/tipe";
import { AngkaHitung, Galat, KepalaLangkah } from "./bagian";

const KOLOM = [
  { kunci: "hpp", nama: "HPP" },
  { kunci: "kemasan", nama: "Kemasan" },
  { kunci: "iklan_total", nama: "Total iklan" },
  { kunci: "biaya_retur_total", nama: "Total biaya retur" },
] as const;

const KISI = "@desktop:grid-cols-[minmax(0,1.6fr)_7rem_4.5rem_repeat(4,minmax(0,1fr))]";

type Props = {
  produk: ProductRow[];
  ringkasan?: HasilKonversi["ringkasan"];
  masalah?: Masalah[];
  sibuk?: boolean;
  galat?: string;
  onSimpan: (biaya: BiayaProduk[]) => void;
  /** Ulangi konversi dengan nama produk sebagai kode, untuk baris tanpa SKU. */
  onPakaiNama?: () => void;
};

export function LangkahPeriksa({ produk, ringkasan, masalah = [], sibuk, galat, onSimpan, onPakaiNama }: Props) {
  const formulir = useRef<HTMLFormElement>(null);
  const [terisi, setTerisi] = useState(() => produk.filter((p) => p.hpp !== null).length);
  const [salah, setSalah] = useState<string[]>([]);

  const isian = (kunci: string) =>
    Array.from(formulir.current?.querySelectorAll<HTMLInputElement>(`input[name^="${kunci}:"]`) ?? []);

  /** Satu kolom yang disalin dari Excel mengisi baris ini dan baris-baris di bawahnya. */
  function tempel(e: ClipboardEvent<HTMLFormElement>) {
    const sasaran = e.target as HTMLInputElement;
    const nilai = e.clipboardData.getData("text").trimEnd().split(/\r?\n/);
    if (nilai.length < 2 || !sasaran.name) return;
    e.preventDefault();
    const kolom = isian(sasaran.name.split(":")[0]);
    const mulai = kolom.indexOf(sasaran);
    nilai.forEach((v, i) => {
      if (kolom[mulai + i]) kolom[mulai + i].value = v.split("\t")[0].trim();
    });
    hitungTerisi();
  }

  const hitungTerisi = () => setTerisi(isian("hpp").filter((i) => i.value.trim()).length);

  function simpan() {
    const data = new FormData(formulir.current!);
    const keliru: string[] = [];
    const biaya = produk.map((p) => {
      const baca = (kunci: string) => {
        const teks = String(data.get(`${kunci}:${p.sku}`) ?? "").trim();
        const nilai = teks ? bacaAngka(teks) : null;
        if (teks && nilai === null) keliru.push(`${kunci}:${p.sku}`);
        return nilai;
      };
      return {
        sku: p.sku,
        hpp: baca("hpp"),
        kemasan: baca("kemasan") ?? 0,
        iklan_total: baca("iklan_total") ?? 0,
        biaya_retur_total: baca("biaya_retur_total") ?? 0,
      };
    });
    setSalah(keliru);
    if (keliru.length) formulir.current!.querySelector<HTMLInputElement>(`[name="${CSS.escape(keliru[0])}"]`)?.focus();
    else onSimpan(biaya);
  }

  const kurang = produk.length - terisi;
  return (
    <form
      ref={formulir}
      noValidate
      onInput={hitungTerisi}
      onPaste={tempel}
      onSubmit={(e) => {
        e.preventDefault();
        simpan();
      }}
      className="flex flex-col gap-7"
    >
      <KepalaLangkah
        judul={
          <>
            <AngkaHitung nilai={produk.length} format={angka} /> produk siap dihitung
          </>
        }
        teks={
          ringkasan?.pesanan ? (
            <>
              Dari <AngkaHitung nilai={ringkasan.baris} format={angka} /> baris dan {angka(ringkasan.pesanan)} pesanan.{" "}
              {ringkasan.pesananBatal > 0 && `${angka(ringkasan.pesananBatal)} pesanan batal tidak dihitung.`}
              {ringkasan.dilewati > 0 && ` ${angka(ringkasan.dilewati)} SKU dengan penjualan terendah dilewati karena batasnya 500.`}
            </>
          ) : (
            "Isi modal dan biaya tiap produk. Kosongkan yang tidak ada."
          )
        }
      />

      {masalah.length > 0 && <DaftarMasalah masalah={masalah} onPakaiNama={onPakaiNama} />}

      <div className="rounded-panel border border-garis bg-surface">
        <div
          aria-hidden="true"
          className={cn("hidden gap-x-4 border-b border-garis px-5 py-3 text-sm font-bold text-muted @desktop:grid", KISI)}
        >
          <span>Produk</span>
          <span className="text-right">Harga jual</span>
          <span className="text-right">Unit</span>
          {KOLOM.map((k) => (
            <span key={k.kunci} className="text-right">
              {k.nama}
            </span>
          ))}
        </div>
        <ul>
          {produk.map((p, i) => (
            <li
              key={p.sku}
              className={cn(
                "grid gap-x-4 gap-y-4 border-b border-garis px-5 py-4 last:border-b-0 @desktop:items-center @desktop:py-3",
                KISI,
              )}
            >
              <div className="min-w-0">
                <p className="leading-snug font-bold">{p.nama}</p>
                <p className="text-sm break-all text-muted">{p.sku}</p>
              </div>
              <p className="angka flex justify-between gap-4 @desktop:contents">
                <span className="@desktop:text-right">
                  <span className="text-sm text-muted @desktop:sr-only">Harga jual </span>
                  {rupiah(p.harga_jual)}
                </span>
                <span className="@desktop:text-right">
                  <span className="text-sm text-muted @desktop:sr-only">Unit </span>
                  {angka(p.unit)}
                  {p.retur_unit > 0 && <span className="block text-sm text-muted">{p.retur_unit} retur</span>}
                </span>
              </p>
              <div className="grid grid-cols-2 gap-3 @tablet:grid-cols-4 @desktop:contents">
                {KOLOM.map(({ kunci, nama }) => {
                  const id = `${kunci}:${p.sku}`;
                  const keliru = salah.includes(id);
                  const nilai = p[kunci];
                  return (
                    <label key={kunci} className="flex min-w-0 flex-col gap-2">
                      <span className="text-sm text-muted @desktop:sr-only">{nama}</span>
                      <Input
                        name={id}
                        data-demo={kunci === "hpp" && p.hpp === null ? "isi-hpp" : undefined}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={kunci === "hpp" ? "Isi HPP" : "0"}
                        defaultValue={nilai ? angka(nilai) : nilai === 0 && kunci === "hpp" ? "0" : ""}
                        aria-invalid={keliru || undefined}
                        aria-describedby={keliru ? `galat-${i}` : undefined}
                        className={cn("angka text-right", kunci === "hpp" && "font-bold")}
                      />
                    </label>
                  );
                })}
              </div>
              {salah.some((s) => s.endsWith(`:${p.sku}`)) && (
                <p id={`galat-${i}`} className="text-sm font-bold text-bawah @desktop:col-span-full @desktop:text-right">
                  Tulis angka saja, misalnya 25.000.
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>

      {galat && <Galat pesan={galat} onCoba={simpan} />}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p className="max-w-[60ch] text-muted">
          <strong className="text-ink">
            HPP terisi {terisi} dari {produk.length}.
          </strong>{" "}
          {kurang > 0
            ? `${kurang} produk tanpa HPP dilewati dulu, marginnya belum bisa dihitung.`
            : "Semua produk bisa dihitung."}{" "}
          Punya daftarnya di Excel? Salin satu kolom, lalu tempel di baris pertama.
        </p>
        <Button type="submit" data-demo="simpan-biaya" disabled={sibuk}>
          {sibuk ? "Menghitung" : "Simpan dan hitung margin"}
        </Button>
      </div>
    </form>
  );
}

const PENJELASAN: Record<Masalah["jenis"], { judul: string; saran: string }> = {
  sku_kosong: {
    judul: "Produk tanpa kode SKU belum ikut dihitung",
    saran: "Isi Nomor Referensi SKU di Shopee lalu ekspor ulang, atau pakai nama produknya sebagai kode.",
  },
  sku_ganda: { judul: "Kode SKU ini muncul lebih dari sekali", saran: "Hanya baris pertamanya yang dipakai." },
  angka_tidak_terbaca: {
    judul: "Harga atau jumlahnya tidak terbaca",
    saran: "Barisnya dilewati. Bila berkasnya pernah disimpan ulang dari Excel, unggah berkas asli dari Shopee.",
  },
};

function DaftarMasalah({ masalah, onPakaiNama }: { masalah: Masalah[]; onPakaiNama?: () => void }) {
  return (
    <div className="flex flex-col gap-5 rounded-panel bg-belum-latar p-6 text-belum">
      {(Object.keys(PENJELASAN) as Masalah["jenis"][]).map((jenis) => {
        const isi = masalah.filter((m) => m.jenis === jenis);
        if (!isi.length) return null;
        return (
          <div key={jenis}>
            <p className="font-bold">{PENJELASAN[jenis].judul}</p>
            <p>{PENJELASAN[jenis].saran}</p>
            <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5">
              {isi.map((m) => (
                <li key={m.nama}>
                  {m.nama}
                  {m.unit > 0 ? `, ${angka(m.unit)} unit` : `, ${angka(m.baris)} baris`}
                </li>
              ))}
            </ul>
            {jenis === "sku_kosong" && onPakaiNama && (
              <Button variant="outline" className="mt-4" onClick={onPakaiNama}>
                Pakai nama produk
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
