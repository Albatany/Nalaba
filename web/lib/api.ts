import type { components } from "./api-types";
import type { BiayaProduk, Keputusan, Langkah, Riwayat, Run, RunRequest, TarifRequest, Toko } from "./tipe";

type S = components["schemas"];

/** Galat yang pesannya sudah siap dibaca penjual. */
export class GalatApi extends Error {
  constructor(
    pesan: string,
    readonly status: number,
  ) {
    super(pesan);
  }
}

const PUTUS = "Tidak tersambung ke server. Periksa koneksi internetmu, lalu coba lagi.";
const RUSAK = "Server sedang bermasalah. Datamu aman, coba lagi sebentar lagi.";

async function kirim(jalur: string, opsi: RequestInit & { isi?: unknown } = {}): Promise<Response> {
  const { isi, ...sisa } = opsi;
  let jawab: Response;
  try {
    jawab = await fetch(`/api${jalur}`, {
      ...sisa,
      ...(isi !== undefined && { body: JSON.stringify(isi), headers: { "Content-Type": "application/json" } }),
    });
  } catch {
    throw new GalatApi(PUTUS, 0);
  }
  if (jawab.ok) return jawab;
  const detail = await jawab.json().then(
    (j) => j.detail,
    () => null,
  );
  throw new GalatApi(typeof detail === "string" ? detail : RUSAK, jawab.status);
}

const json = async <T>(jalur: string, opsi?: Parameters<typeof kirim>[1]): Promise<T> => (await kirim(jalur, opsi)).json();

export const api = {
  /** Null berarti peramban ini memang belum punya toko. */
  toko: async (): Promise<Toko | null> => {
    const jawab = await kirim("/margins");
    return jawab.status === 204 ? null : jawab.json();
  },
  impor: (isi: S["ImportRequest"]) => json<Toko>("/import", { method: "POST", isi }),
  biaya: (produk: BiayaProduk[]) => json<Toko>("/products", { method: "PUT", isi: { produk } }),
  tarif: (isi: TarifRequest) => json<S["TarifResponse"]>("/fees", { method: "PUT", isi }),
  riwayat: () => json<Riwayat[]>("/history"),
  run: (id: string) => json<Run>(`/runs/${id}`),
  putuskan: (id: string, keputusan: Keputusan) =>
    json<Run>(`/runs/${id}/decision`, { method: "POST", isi: { keputusan: [keputusan] } }),
  hapus: async () => void (await kirim("/session", { method: "DELETE" })),

  /** Jalankan agen. Tiap langkah dikabarkan begitu selesai, hasil akhirnya dikembalikan. */
  async jalankan(isi: RunRequest, onLangkah: (l: Langkah) => void): Promise<Run> {
    const jawab = await kirim("/runs", { method: "POST", isi });
    let hasil: Run | null = null;
    try {
      for await (const { jenis, data } of bacaPeristiwa(jawab.body!)) {
        if (jenis === "langkah") onLangkah(data as Langkah);
        else if (jenis === "selesai") hasil = data as Run;
        else if (jenis === "galat") throw new GalatApi((data as { pesan: string }).pesan, 500);
      }
    } catch (e) {
      throw e instanceof GalatApi ? e : new GalatApi(PUTUS, 0);
    }
    if (!hasil) throw new GalatApi(PUTUS, 0);
    return hasil;
  },
};

/** Urai aliran text/event-stream menjadi pasangan jenis dan data. */
export async function* bacaPeristiwa(aliran: ReadableStream<Uint8Array>): AsyncGenerator<{ jenis: string; data: unknown }> {
  const pembaca = aliran.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let sisa = "";
  while (true) {
    const { done, value } = await pembaca.read();
    sisa += value ?? "";
    const potongan = sisa.split(/\r?\n\r?\n/);
    sisa = potongan.pop()!;
    for (const p of potongan) {
      const baris = p.split(/\r?\n/);
      const isi = (awalan: string) =>
        baris
          .filter((b) => b.startsWith(awalan))
          .map((b) => b.slice(awalan.length).trimStart())
          .join("\n");
      const data = isi("data:");
      if (data) yield { jenis: isi("event:") || "message", data: JSON.parse(data) };
    }
    if (done) return;
  }
}
