"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, ViewTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "./logo";

const MENU = [
  { href: "/", label: "Beranda" },
  { href: "/app", label: "Toko saya" },
  { href: "/panduan", label: "Panduan" },
] as const;

export const TAUTAN_CONTOH = "/app?contoh=1";

export function Header() {
  const jalur = usePathname();
  return (
    <header
      className="sticky top-0 z-40 border-b border-garis bg-paper pt-[env(safe-area-inset-top)]"
      style={{ viewTransitionName: "kepala" }}
    >
      <div className="wadah flex h-(--tinggi-header) items-center justify-between gap-6">
        <Link href="/" className="flex h-11 items-center gap-2.5 rounded-kecil text-xl font-bold tracking-tight">
          <Logo gerak />
          Nalaba
        </Link>
        <nav aria-label="Menu utama" className="hidden h-full sm:flex">
          {MENU.map(({ href, label }) => {
            const aktif = jalur === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={aktif ? "page" : undefined}
                className="relative flex h-full items-center px-4 font-bold text-muted hover:text-ink aria-[current]:text-ink lg:px-5"
              >
                {label}
                {aktif && (
                  <ViewTransition name="penanda-menu" share="penanda-menu" default="none">
                    <span aria-hidden="true" className="absolute inset-x-4 bottom-0 h-1 rounded-t-full bg-sakura lg:inset-x-5" />
                  </ViewTransition>
                )}
              </Link>
            );
          })}
        </nav>
        <Button asChild variant="outline" className="hidden sm:inline-flex">
          <Link href={TAUTAN_CONTOH}>Coba data contoh</Link>
        </Button>
        <MenuPonsel jalur={jalur} />
      </div>
    </header>
  );
}

function MenuPonsel({ jalur }: { jalur: string }) {
  const [buka, setBuka] = useState(false);
  return (
    <Sheet open={buka} onOpenChange={setBuka}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="-mr-2.5 sm:hidden" aria-label="Buka menu">
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent>
        <div className="flex h-(--tinggi-header) shrink-0 items-center justify-between border-b border-garis pr-2.5 pl-5">
          <SheetTitle className="text-base">Menu</SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon" aria-label="Tutup menu">
              <X aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        <nav aria-label="Menu utama" className="flex flex-col px-5 py-3">
          {MENU.map(({ href, label }) => (
            <SheetClose key={href} asChild>
              <Link
                href={href}
                aria-current={jalur === href ? "page" : undefined}
                className="flex min-h-14 items-center border-b border-garis text-xl font-bold text-muted aria-[current]:text-ink"
              >
                {label}
                {jalur === href && <span aria-hidden="true" className="ml-auto size-2.5 rounded-full bg-sakura" />}
              </Link>
            </SheetClose>
          ))}
        </nav>
        <div className="mt-auto p-5">
          <SheetClose asChild>
            <Button asChild size="lg" className="w-full">
              <Link href={TAUTAN_CONTOH}>Coba data contoh</Link>
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
