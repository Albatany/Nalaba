import type { ReactNode } from "react";
import { Footer } from "./footer";

/** Isi tiap halaman beserta footernya. Gerak masuknya diatur `.halaman` di globals.css. */
export function Halaman({ children, ringkas }: { children: ReactNode; ringkas?: boolean }) {
  return (
    <div className="halaman flex grow flex-col">
      <main id="isi" className="grow">
        {children}
      </main>
      <Footer ringkas={ringkas} />
    </div>
  );
}
