import type { Metadata } from "next";
import { Suspense } from "react";
import { Halaman } from "@/components/kerangka/halaman";
import { TokoSaya } from "@/components/toko/toko-saya";

export const metadata: Metadata = {
  title: "Toko saya",
  description: "Unggah ekspor pesanan Shopee, periksa margin tiap produk, lalu setujui harga baru yang disusun agen. Tanpa akun.",
  alternates: { canonical: "/app" },
};

export default function HalamanToko() {
  return (
    <Halaman ringkas>
      <Suspense fallback={<div className="wadah min-h-[70dvh] pt-10 text-4xl font-bold">Toko saya</div>}>
        <TokoSaya />
      </Suspense>
    </Halaman>
  );
}
