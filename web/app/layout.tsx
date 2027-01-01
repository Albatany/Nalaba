import type { Metadata, Viewport } from "next";
import { Header } from "@/components/kerangka/header";
import { ALAMAT, DESKRIPSI, JUDUL } from "@/lib/situs";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(ALAMAT),
  title: { default: JUDUL, template: "%s | Nalaba" },
  description: DESKRIPSI,
  applicationName: "Nalaba",
  openGraph: { type: "website", locale: "id_ID", siteName: "Nalaba", title: JUDUL, description: DESKRIPSI, url: "/" },
  twitter: { card: "summary_large_image", title: JUDUL, description: DESKRIPSI },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF7EE" },
    { media: "(prefers-color-scheme: dark)", color: "#1E1518" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" data-scroll-behavior="smooth">
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#isi"
          className="fixed top-2 left-2 z-60 -translate-y-20 rounded-kendali bg-ink px-5 py-3 font-bold text-paper focus-visible:translate-y-0"
        >
          Langsung ke isi
        </a>
        <Header />
        {children}
      </body>
    </html>
  );
}
