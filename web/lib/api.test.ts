import { afterEach, describe, expect, it, vi } from "vitest";
import { api, bacaPeristiwa } from "./api";

const aliran = (...potongan: string[]) =>
  new ReadableStream<Uint8Array>({
    start(k) {
      potongan.forEach((p) => k.enqueue(new TextEncoder().encode(p)));
      k.close();
    },
  });

async function kumpulkan(a: ReadableStream<Uint8Array>) {
  const hasil = [];
  for await (const p of bacaPeristiwa(a)) hasil.push(p);
  return hasil;
}

afterEach(() => vi.unstubAllGlobals());

describe("bacaPeristiwa", () => {
  it("menyatukan peristiwa yang terpotong di tengah", async () => {
    const hasil = await kumpulkan(aliran('event: langkah\nda', 'ta: {"a":1}\n', '\nevent: selesai\ndata: {"b":"é"}\n\n'));
    expect(hasil).toEqual([
      { jenis: "langkah", data: { a: 1 } },
      { jenis: "selesai", data: { b: "é" } },
    ]);
  });

  it("mengabaikan komentar penjaga sambungan dan menerima CRLF", async () => {
    expect(await kumpulkan(aliran(": ping\r\n\r\nevent: langkah\r\ndata: 1\r\n\r\n"))).toEqual([{ jenis: "langkah", data: 1 }]);
  });
});

describe("api", () => {
  it("meneruskan pesan dari server", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ detail: "Batas 10 jalan per jam." }, { status: 429 }));
    await expect(api.toko()).rejects.toMatchObject({ message: "Batas 10 jalan per jam.", status: 429 });
  });

  it("menjelaskan jaringan putus", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(api.toko()).rejects.toThrow(/koneksi internet/);
  });

  it("tidak membocorkan galat mentah", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>502</html>", { status: 502 }));
    await expect(api.toko()).rejects.toThrow(/Server sedang bermasalah/);
  });

  it("gagal bila aliran agen berhenti sebelum selesai", async () => {
    vi.stubGlobal("fetch", async () => new Response(aliran('event: langkah\ndata: {"alat":"x"}\n\n')));
    const langkah: unknown[] = [];
    await expect(api.jalankan({ tujuan: "x", batas: null }, (l) => langkah.push(l))).rejects.toThrow(/Tidak tersambung/);
    expect(langkah).toHaveLength(1);
  });
});
