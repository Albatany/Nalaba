"use client";

import { Halaman } from "@/components/kerangka/halaman";
import { Galat } from "@/components/toko/bagian";

/** Jaring terakhir bila tampilan gagal digambar. Kegagalan jaringan sudah ditangani di tempatnya sendiri. */
export default function GalatHalaman({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Halaman ringkas>
      <div className="wadah flex flex-col gap-6 pt-14 pb-24 md:pt-20">
        <h1 className="text-3xl md:text-4xl">Halaman ini gagal ditampilkan</h1>
        <Galat pesan="Ada yang tidak beres di sisi kami. Data tokomu tetap tersimpan, jadi coba muat lagi." onCoba={retry} />
      </div>
    </Halaman>
  );
}
