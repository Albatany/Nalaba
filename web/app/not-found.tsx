import type { Metadata } from "next";
import Link from "next/link";
import { Halaman } from "@/components/kerangka/halaman";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Halaman tidak ada" };

export default function TidakAda() {
  return (
    <Halaman ringkas>
      <div className="wadah flex flex-col items-start gap-4 pt-14 pb-24 md:pt-20">
        <h1 className="text-3xl md:text-4xl">Halaman ini tidak ada</h1>
        <p className="max-w-[56ch] text-muted">Alamatnya mungkin salah ketik. Tokomu tidak terpengaruh, dan masih bisa dibuka dari sini.</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/app">Buka Toko saya</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Ke Beranda</Link>
          </Button>
        </div>
      </div>
    </Halaman>
  );
}
