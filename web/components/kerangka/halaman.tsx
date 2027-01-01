import { ViewTransition, type ReactNode } from "react";
import { Footer } from "./footer";

/** Isi tiap halaman. Saat berpindah, halaman lama memudar dan yang baru bergeser masuk. */
export function Halaman({ children, ringkas }: { children: ReactNode; ringkas?: boolean }) {
  return (
    <ViewTransition enter="halaman" exit="halaman" default="none">
      <div className="flex grow flex-col">
        <main id="isi" className="grow">
          {children}
        </main>
        <Footer ringkas={ringkas} />
      </div>
    </ViewTransition>
  );
}
