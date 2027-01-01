"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { angka, margin, rupiah, waktuWib } from "@/lib/format";
import type { Riwayat } from "@/lib/tipe";
import { Galat, KepalaLangkah, Kosong, Lencana, Memuat } from "./bagian";
import { Perubahan } from "./perubahan";

type Props = {
  riwayat: Riwayat[] | null;
  galat?: string;
  menghapus?: boolean;
  onMuatUlang: () => void;
  onHapus: () => void;
  onUsulan: () => void;
};

export function LangkahRiwayat({ riwayat, galat, menghapus, onMuatUlang, onHapus, onUsulan }: Props) {
  const [yakin, setYakin] = useState(false);
  const diterapkan = riwayat?.filter((r) => r.status === "diterapkan").length ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <KepalaLangkah
        judul={diterapkan ? `${angka(diterapkan)} harga baru diterapkan` : "Riwayat keputusan"}
        teks="Perubahan ini hanya ada di toko simulasi. Masukkan sendiri harga yang kamu setujui di Seller Centre."
      />

      {galat ? (
        <Galat pesan={galat} onCoba={onMuatUlang} />
      ) : riwayat === null ? (
        <Memuat teks="Memuat riwayat" />
      ) : riwayat.length === 0 ? (
        <Kosong
          judul="Belum ada keputusan"
          teks="Setelah kamu menyetujui, mengubah, atau menolak usulan, catatannya muncul di sini."
          aksi={<Button onClick={onUsulan}>Buka usulan</Button>}
        />
      ) : (
        <ul className="rounded-panel border border-garis bg-surface">
          {riwayat.map((r) => (
            <li
              key={r.id}
              className="grid animate-masuk gap-x-6 gap-y-2 border-b border-garis px-5 py-4 last:border-b-0 @tablet:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] @tablet:items-center @desktop:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_7rem]"
            >
              <div className="min-w-0">
                <p className="leading-snug font-bold">{r.nama}</p>
                <p className="text-sm text-muted">
                  <time dateTime={r.waktu}>{waktuWib(r.waktu)}</time>
                </p>
              </div>
              <p className="flex justify-between gap-4">
                <span className="text-muted @desktop:sr-only">Harga jual</span>
                <Perubahan dari={rupiah(r.harga_jual_lama)} ke={rupiah(r.harga_jual_baru)} />
              </p>
              <p className="flex justify-between gap-4 @tablet:col-start-2 @desktop:col-start-auto">
                <span className="text-muted @desktop:sr-only">Margin</span>
                <Perubahan dari={margin(r.margin_bp_lama)} ke={margin(r.margin_bp_baru)} />
              </p>
              <Lencana
                status={r.status}
                className="justify-self-start @tablet:col-start-3 @tablet:row-span-2 @tablet:row-start-1 @tablet:justify-self-end @desktop:col-start-auto @desktop:row-span-1"
              />
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-panel bg-cream p-6">
        <p className="max-w-[60ch]">
          <strong>Sudah selesai?</strong> Semua data terhapus sendiri dalam 48 jam. Kamu juga bisa menghapusnya sekarang.
        </p>
        <Button variant="outline" data-demo="hapus" disabled={menghapus} onClick={() => setYakin(true)}>
          {menghapus ? "Menghapus" : "Hapus data saya"}
        </Button>
      </div>

      <Dialog open={yakin} onOpenChange={setYakin}>
        <DialogContent>
          <DialogTitle>Hapus semua data toko ini?</DialogTitle>
          <DialogDescription>
            Produk, biaya, usulan, dan riwayat di toko simulasi akan dihapus dan tidak bisa dikembalikan. Toko Shopee aslimu tidak
            berubah.
          </DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Batal</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={onHapus}>Hapus data saya</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
