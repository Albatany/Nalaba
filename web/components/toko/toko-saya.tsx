"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { api, GalatApi } from "@/lib/api";
import contohProduk from "@/lib/contoh.json";
import { bacaBerkas } from "@/lib/convert/baca";
import { kenaliLembar, type LembarAsing, type LembarDikenali } from "@/lib/convert/kolom";
import { konversi, type HasilKonversi } from "@/lib/convert/konversi";
import { bacaPersen } from "@/lib/convert/angka";
import { persen, waktuWib } from "@/lib/format";
import type { BiayaProduk, Constraints, DampakTarif, Keputusan, Langkah, ProductRow, Riwayat, Run, Toko } from "@/lib/tipe";
import { Galat, Memuat } from "./bagian";
import { LangkahMargin } from "./langkah-margin";
import { LangkahPeriksa } from "./langkah-periksa";
import { LangkahRiwayat } from "./langkah-riwayat";
import { LangkahUnggah, PemetaanManual } from "./langkah-unggah";
import { LangkahUsulan } from "./langkah-usulan";
import { LANGKAH, PenandaLangkah, type IdLangkah } from "./penanda-langkah";

// Penanda bahwa peramban ini punya toko. Isinya bukan kunci, hanya supaya pengunjung baru tidak perlu menunggu server.
const PENANDA = "nalaba-ada-toko";
const ingat = (ada: boolean) => {
  try {
    if (ada) localStorage.setItem(PENANDA, "1");
    else localStorage.removeItem(PENANDA);
  } catch {
    // Penyimpanan diblokir peramban. Tidak masalah, toko tetap ditanyakan ke server.
  }
};
const mungkinAda = () => {
  try {
    return localStorage.getItem(PENANDA) !== null;
  } catch {
    return true;
  }
};

const BATAS_BAWAAN: Constraints = { target_margin_bp: 1500, maks_naik_bp: 1000 };

const kalimat = (b: Constraints) => `margin ${persen(b.target_margin_bp)}, naik maksimal ${persen(b.maks_naik_bp)}`;
const pesan = (e: unknown) => (e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.");

type Sibuk = "berkas" | "contoh" | "biaya" | "tarif" | "hapus" | null;
type Impor = { produk: ProductRow[]; ringkasan?: HasilKonversi["ringkasan"]; masalah?: HasilKonversi["masalah"]; contoh?: boolean };

export function TokoSaya() {
  const param = useSearchParams();
  const [toko, setToko] = useState<Toko | null>(null);
  const [siap, setSiap] = useState(false);
  const [sibuk, setSibuk] = useState<Sibuk>(null);
  const [galat, setGalat] = useState("");
  const [galatMuat, setGalatMuat] = useState("");

  const [lembar, setLembar] = useState<LembarDikenali | null>(null);
  const [asing, setAsing] = useState<LembarAsing | null>(null);
  const [hasil, setHasil] = useState<Pick<Impor, "ringkasan" | "masalah">>({});
  const [dampak, setDampak] = useState<{ jatuh: DampakTarif[]; usulan_batal: number } | undefined>();

  const [tujuan, setTujuan] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [jejak, setJejak] = useState<Langkah[]>([]);
  const [berjalan, setBerjalan] = useState(false);
  const [memutuskan, setMemutuskan] = useState<string>();
  const [galatUsulan, setGalatUsulan] = useState<{ id: string; pesan: string }>();
  const [riwayat, setRiwayat] = useState<Riwayat[] | null>(null);
  const [galatRiwayat, setGalatRiwayat] = useState("");
  /** Impor yang menunggu izin karena akan menggantikan data toko penjual. */
  const [pengganti, setPengganti] = useState<Impor | null>(null);

  const diminta = param.get("langkah") as IdLangkah | null;
  const langkah: IdLangkah = toko && LANGKAH.some((l) => l.id === diminta) ? diminta! : "unggah";

  const buka = useCallback((id: IdLangkah, ganti = false) => {
    const alamat = id === "unggah" ? "/app" : `/app?langkah=${id}`;
    window.history[ganti ? "replaceState" : "pushState"](null, "", alamat);
    setGalat("");
    window.scrollTo({ top: 0 });
  }, []);

  /** Sesi yang sudah kedaluwarsa kembali ke Unggah dengan penjelasannya. */
  const gagal = useCallback(
    (e: unknown, tampilkan: (p: string) => void = setGalat) => {
      if (e instanceof GalatApi && e.status === 401) {
        ingat(false);
        setToko(null);
        setRun(null);
        setRiwayat(null);
        buka("unggah", true);
        setGalat(e.message);
      } else tampilkan(pesan(e));
    },
    [buka],
  );

  const impor = useCallback(
    async ({ produk, ringkasan, masalah, contoh = false }: Impor, batas: Constraints = BATAS_BAWAAN) => {
      setSibuk(contoh ? "contoh" : "berkas");
      setGalat("");
      try {
        const baru = await api.impor({ produk, batas, contoh });
        ingat(true);
        setToko(baru);
        setHasil({ ringkasan, masalah });
        setDampak(undefined);
        setRun(null);
        setJejak([]);
        setRiwayat(null);
        setTujuan(kalimat(batas));
        return true;
      } catch (e) {
        gagal(e);
        return false;
      } finally {
        setSibuk(null);
      }
    },
    [gagal],
  );

  const muatContoh = useCallback(
    async (batas?: Constraints) => impor({ produk: contohProduk as ProductRow[], contoh: true }, batas),
    [impor],
  );

  const jalankan = useCallback(
    async (kalimatTujuan: string) => {
      setTujuan(kalimatTujuan);
      setBerjalan(true);
      setJejak([]);
      setGalat("");
      setGalatUsulan(undefined);
      try {
        const baru = await api.jalankan({ tujuan: kalimatTujuan, batas: null }, (l) => setJejak((j) => [...j, l]));
        setRun(baru);
        setToko((t) => t && { ...t, batas: baru.batas });
        api.toko().then(setToko, () => {});
      } catch (e) {
        gagal(e);
      } finally {
        setBerjalan(false);
      }
    },
    [gagal],
  );

  // Tautan dari Beranda membawa maksudnya di alamat: muat contoh, pasang target, atau langsung jalankan agen.
  const sudahMulai = useRef(false);
  const mulai = useCallback(async () => {
    setGalatMuat("");
    const angka = (kunci: string, bawaan: number) => bacaPersen(param.get(kunci) ?? "") ?? bawaan;
    const batas = { target_margin_bp: angka("target", 1500), maks_naik_bp: angka("naik", 1000) };
    let ada: Toko | null = null;
    try {
      ada = mungkinAda() ? await api.toko() : null;
      if (!ada) ingat(false);
      setToko(ada);
      if (ada) setTujuan(kalimat(ada.batas));
      // Usulan yang belum diputuskan tetap ada setelah halaman dimuat ulang.
      if (ada?.run_id) api.run(ada.run_id).then(setRun, () => {});
    } catch (e) {
      if (!(e instanceof GalatApi && e.status === 401)) {
        setGalatMuat(pesan(e));
        return;
      }
      ingat(false);
      setGalat(e.message);
    }
    if (param.get("contoh")) {
      if (ada && !ada.contoh) {
        setPengganti({ produk: contohProduk as ProductRow[], contoh: true });
        buka("margin", true);
      } else if (await muatContoh(batas)) {
        const perintah = param.get("tujuan");
        buka(param.get("jalan") ? "usulan" : "margin", true);
        if (param.get("jalan")) void jalankan(perintah || kalimat(batas));
      }
    } else if (ada && !param.get("langkah")) buka("margin", true);
    setSiap(true);
  }, [param, muatContoh, jalankan, buka]);

  useEffect(() => {
    if (sudahMulai.current) return;
    sudahMulai.current = true;
    void mulai();
  }, [mulai]);

  const ambilRiwayat = useCallback(() => api.riwayat().then(setRiwayat, (e) => gagal(e, setGalatRiwayat)), [gagal]);

  useEffect(() => {
    if (langkah === "riwayat") void ambilRiwayat();
  }, [langkah, ambilRiwayat]);

  /** Data toko sendiri tidak pernah ditimpa diam-diam. */
  async function pakai(isi: Impor) {
    if (toko && !toko.contoh) setPengganti(isi);
    else if (await impor(isi)) buka(isi.contoh ? "margin" : "periksa");
  }

  async function pilihBerkas(berkas: File) {
    setSibuk("berkas");
    setGalat("");
    setAsing(null);
    try {
      const dikenali = kenaliLembar(await bacaBerkas(berkas));
      if (dikenali.jenis === "tidak_dikenal") {
        if (!dikenali.judul.length) throw new Error("Berkas ini tidak berisi tabel. Unggah ekspor pesanan atau templat Nalaba.");
        setAsing(dikenali);
      } else await olah(dikenali);
    } catch (e) {
      setGalat(pesan(e));
    } finally {
      setSibuk(null);
    }
  }

  async function olah(l: LembarDikenali, skuDariNama = false) {
    const h = konversi(l, { skuDariNama });
    setLembar(l);
    setAsing(null);
    if (h.produk.length) return pakai(h);
    const tanpaKode = h.masalah.some((m) => m.jenis === "sku_kosong");
    if (tanpaKode && !skuDariNama) return olah(l, true);
    setGalat("Tidak ada produk yang bisa dihitung dari berkas ini. Pastikan ada pesanan yang tidak batal dalam rentang tanggalnya.");
  }

  async function simpanBiaya(biaya: BiayaProduk[]) {
    setSibuk("biaya");
    setGalat("");
    try {
      setToko(await api.biaya(biaya));
      setRun(null);
      buka("margin");
    } catch (e) {
      gagal(e);
    } finally {
      setSibuk(null);
    }
  }

  async function simpanTarif(tarif: Parameters<typeof api.tarif>[0]) {
    setSibuk("tarif");
    setGalat("");
    try {
      const { toko: baru, ...sisa } = await api.tarif(tarif);
      setToko(baru);
      setDampak(sisa);
      setRun(null);
    } catch (e) {
      gagal(e);
    } finally {
      setSibuk(null);
    }
  }

  async function putuskan(k: Keputusan) {
    if (!run) return;
    setMemutuskan(k.id);
    setGalatUsulan(undefined);
    try {
      setRun(await api.putuskan(run.id, k));
      api.toko().then(setToko, () => {});
    } catch (e) {
      gagal(e, (p) => setGalatUsulan({ id: k.id, pesan: p }));
    } finally {
      setMemutuskan(undefined);
    }
  }

  async function hapus() {
    setSibuk("hapus");
    try {
      await api.hapus();
      ingat(false);
      setToko(null);
      setRun(null);
      setRiwayat(null);
      setLembar(null);
      setHasil({});
      setDampak(undefined);
      buka("unggah", true);
    } catch (e) {
      gagal(e, setGalatRiwayat);
    } finally {
      setSibuk(null);
    }
  }

  return (
    <div className="@container min-h-dvh">
      <div className="wadah flex flex-col gap-8 pt-8 pb-20 @tablet:gap-10 @tablet:pt-10 @desktop:pb-28">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h1 className="text-3xl @tablet:text-4xl">Toko saya</h1>
          {toko && (
            <p className="text-sm text-muted">
              {toko.contoh ? "Data contoh" : "Data tokomu"}, terhapus sendiri {waktuWib(toko.kedaluwarsa)}
            </p>
          )}
        </div>
        <PenandaLangkah aktif={langkah} adaData={!!toko} onPilih={buka} />

        {galatMuat ? (
          <Galat pesan={galatMuat} onCoba={mulai} />
        ) : !siap ? (
          <Memuat teks="Memuat toko" baris={5} />
        ) : (
          <div key={langkah} className="animate-masuk">
            {langkah === "unggah" &&
              (asing ? (
                <PemetaanManual lembar={asing} onPakai={(peta) => olah({ ...asing, jenis: "ekspor", peta })} onBatal={() => setAsing(null)} />
              ) : (
                <LangkahUnggah
                  sibuk={sibuk === "berkas" || sibuk === "contoh" ? sibuk : undefined}
                  galat={galat}
                  onBerkas={pilihBerkas}
                  onContoh={() => pakai({ produk: contohProduk as ProductRow[], contoh: true })}
                />
              ))}
            {langkah === "periksa" && toko && (
              <LangkahPeriksa
                key={toko.produk.length}
                produk={toko.produk}
                {...hasil}
                sibuk={sibuk === "biaya"}
                galat={galat}
                onSimpan={simpanBiaya}
                onPakaiNama={lembar ? () => olah(lembar, true) : undefined}
              />
            )}
            {langkah === "margin" && toko && (
              <LangkahMargin
                toko={toko}
                dampak={dampak}
                sibuk={sibuk === "tarif"}
                galat={galat}
                onTarif={simpanTarif}
                onLanjut={() => buka("usulan")}
                onIsiHpp={() => buka("periksa")}
              />
            )}
            {langkah === "usulan" && toko && (
              <LangkahUsulan
                key={tujuan}
                tujuan={tujuan}
                run={run}
                jejak={jejak}
                berjalan={berjalan}
                sibuk={memutuskan}
                galat={galat}
                galatUsulan={galatUsulan}
                onJalankan={jalankan}
                onPutuskan={putuskan}
                onRiwayat={() => buka("riwayat")}
              />
            )}
            {langkah === "riwayat" && toko && (
              <LangkahRiwayat
                riwayat={riwayat}
                galat={galatRiwayat}
                menghapus={sibuk === "hapus"}
                onMuatUlang={() => {
                  setGalatRiwayat("");
                  void ambilRiwayat();
                }}
                onHapus={hapus}
                onUsulan={() => buka("usulan")}
              />
            )}
          </div>
        )}
      </div>

      <Dialog open={!!pengganti} onOpenChange={(b) => !b && setPengganti(null)}>
        <DialogContent>
          <DialogTitle>Ganti data tokomu?</DialogTitle>
          <DialogDescription>
            Produk, biaya, usulan, dan riwayat yang sekarang akan dihapus lalu diganti{" "}
            {pengganti?.contoh ? "data contoh" : "isi berkas baru"}.
          </DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Batal</Button>
            </DialogClose>
            <Button
              onClick={async () => {
                const isi = pengganti!;
                setPengganti(null);
                if (await impor(isi)) buka(isi.contoh ? "margin" : "periksa");
              }}
            >
              Ganti data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
