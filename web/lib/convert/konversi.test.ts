import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contoh from "../../../sample-data/produk-contoh.json";
import { bacaAngka, bacaPersen } from "./angka";
import { bacaBerkas } from "./baca";
import { kenaliLembar, type Sel } from "./kolom";
import { konversi } from "./konversi";

const JUDUL = [
  "No. Pesanan",
  "Status Pesanan",
  "SKU Induk",
  "Nama Produk",
  "Nomor Referensi SKU",
  "Nama Variasi",
  "Harga Awal",
  "Harga Setelah Diskon",
  "Jumlah",
  "Returned quantity",
  "Voucher Ditanggung Penjual",
  "Username (Pembeli)",
  "No. Telepon",
  "Alamat Pengiriman",
];

type Baris = Partial<Record<"no" | "status" | "induk" | "nama" | "sku" | "variasi" | "awal" | "jual", Sel>> & {
  n?: Sel;
  retur?: Sel;
  voucher?: Sel;
};

const baris = (b: Baris): Sel[] => [
  b.no ?? "P1",
  b.status ?? "Selesai",
  b.induk ?? "",
  b.nama ?? "Tas",
  b.sku ?? "A",
  b.variasi ?? "",
  b.awal ?? "55.000",
  b.jual ?? "50.000",
  b.n ?? "1",
  b.retur ?? "0",
  b.voucher ?? "0",
  "pembeli_rahasia",
  "081234567890",
  "Jalan Rahasia 1",
];

function olah(isi: Baris[], awal: Sel[][] = []) {
  const lembar = kenaliLembar([{ nama: "orders", baris: [...awal, JUDUL, ...isi.map(baris)] }]);
  if (lembar.jenis === "tidak_dikenal") throw new Error("judul tidak dikenali");
  return konversi(lembar);
}

const menurutSku = (h: ReturnType<typeof konversi>) => Object.fromEntries(h.produk.map((p) => [p.sku, p]));

describe("bacaAngka", () => {
  it.each([
    ["50.400", 50400],
    ["Rp50.400", 50400],
    ["Rp 50.400", 50400],
    ["50400", 50400],
    [50400, 50400],
    ["IDR 1.250.000", 1250000],
    ["50.400,00", 50400],
    ["50,400", 50400],
    ["50,400.00", 50400],
    ["12.345,6", 12346],
    ["0", 0],
    ["7", 7],
    [" 1.000 ", 1000],
  ])("%j dibaca %d", (masukan, harapan) => expect(bacaAngka(masukan)).toBe(harapan));

  it.each(["", "-", "abc", "12 buah", null, undefined, "1.2.3", Number.NaN, "-500"])("%j bukan angka", (masukan) =>
    expect(bacaAngka(masukan)).toBeNull(),
  );
});

describe("bacaPersen", () => {
  it.each([
    ["8", 800],
    ["6,5", 650],
    ["6.5 %", 650],
    ["12,25", 1225],
    ["100", 10000],
    ["0", 0],
  ])("%j dibaca %d basis poin", (masukan, harapan) => expect(bacaPersen(masukan)).toBe(harapan));

  it.each(["", "abc", "101", "-3", "6,555"])("%j ditolak", (masukan) => expect(bacaPersen(masukan)).toBeNull());
});

describe("kenaliLembar", () => {
  it("mencari baris judul walau didahului baris lain", () => {
    expect(olah([{}], [["Laporan Desember"], []]).produk).toHaveLength(1);
  });

  it("mengenali judul tanpa peduli huruf besar, spasi, dan tanda baca", () => {
    const judul = JUDUL.map((j) => `  ${j.toUpperCase().replace(". ", " ")} `);
    expect(kenaliLembar([{ nama: "x", baris: [judul, baris({})] }]).jenis).toBe("ekspor");
  });

  it("memilih lembar yang judulnya dikenali, bukan yang pertama", () => {
    const hasil = kenaliLembar([
      { nama: "Petunjuk", baris: [["Kolom", "Cara mengisi"], ["SKU", "Wajib"]] },
      { nama: "orders", baris: [JUDUL, baris({})] },
    ]);
    expect(hasil.jenis).toBe("ekspor");
  });

  it("menyerahkan ke pemetaan manual bila judul asing, dengan tebakan yang sudah terisi", () => {
    const hasil = kenaliLembar([{ nama: "x", baris: [["Kode", "Nama Produk", "Qty", "Harga"], ["A", "Tas", 2, 5000]] }]);
    expect(hasil.jenis).toBe("tidak_dikenal");
    expect(hasil.peta.nama).toBe(1);
    expect(hasil.judul).toEqual(["Kode", "Nama Produk", "Qty", "Harga"]);
  });
});

describe("konversi ekspor", () => {
  it("menjumlah unit dan tidak menghitung pesanan batal", () => {
    const h = olah([
      { no: "P1", n: 2 },
      { no: "P2", n: 3 },
      { no: "P3", n: 9, status: "Batal" },
      { no: "P4", n: 9, status: "Dibatalkan oleh Pembeli" },
    ]);
    expect(h.produk[0]).toMatchObject({ unit: 5, pesanan: "2" });
    expect(h.ringkasan).toMatchObject({ baris: 4, pesanan: 2, pesananBatal: 2 });
  });

  it("membagi satu pesanan rata ke produk yang berbeda", () => {
    const h = menurutSku(
      olah([
        { no: "P1", sku: "A" },
        { no: "P1", sku: "B" },
        { no: "P1", sku: "C" },
        { no: "P2", sku: "A", n: 1 },
        { no: "P2", sku: "A", n: 2 },
      ]),
    );
    expect(h.A.pesanan).toBe("1.3333");
    expect(h.B.pesanan).toBe("0.3333");
    expect(h.A.unit).toBe(4);
  });

  it("menghitung harga sebagai rata-rata tertimbang yang dibulatkan", () => {
    const h = olah([
      { no: "P1", awal: "60.000", jual: "50.000", n: 1 },
      { no: "P2", awal: "55.000", jual: "47.000", n: 2 },
    ]);
    expect(h.produk[0]).toMatchObject({ harga_awal: 56667, harga_jual: 48000 });
  });

  it("menghitung voucher sekali bila nilainya berulang di tiap baris pesanan", () => {
    const h = menurutSku(
      olah([
        { no: "P1", sku: "A", jual: "60.000", voucher: "9.000" },
        { no: "P1", sku: "B", jual: "30.000", voucher: "9.000" },
      ]),
    );
    expect([h.A.voucher_unit, h.B.voucher_unit]).toEqual([6000, 3000]);
  });

  it("menjumlah voucher bila berkas menulis nilai berbeda per baris", () => {
    const h = menurutSku(
      olah([
        { no: "P1", sku: "A", jual: "60.000", voucher: "6.000" },
        { no: "P1", sku: "B", jual: "30.000", voucher: "3.000" },
        { no: "P2", sku: "A", jual: "60.000", voucher: "1.000" },
        { no: "P2", sku: "B", jual: "60.000", voucher: "1.000" },
      ]),
    );
    expect([h.A.voucher_unit, h.B.voucher_unit]).toEqual([3500, 2000]);
  });

  it("membaca unit retur", () => {
    expect(olah([{ n: 3, retur: 1 }]).produk[0]).toMatchObject({ unit: 3, retur_unit: 1 });
  });

  it("memakai SKU Induk dan variasi bila Nomor Referensi SKU kosong", () => {
    const h = olah([{ sku: "", induk: "TAS", variasi: "Merah, L" }]);
    expect(h.produk[0]).toMatchObject({ sku: "TAS Merah, L", nama: "Tas, Merah, L" });
  });

  it("mendaftar produk tanpa SKU sebagai masalah, dan bisa memakai nama sebagai kode", () => {
    const isi: Baris[] = [{ sku: "", induk: "", nama: "Topi" }, { no: "P2", sku: "", nama: "Topi", n: 4 }, { no: "P3" }];
    const h = olah(isi);
    expect(h.produk.map((p) => p.sku)).toEqual(["A"]);
    expect(h.masalah).toEqual([{ jenis: "sku_kosong", nama: "Topi", baris: 2, unit: 5 }]);

    const lembar = kenaliLembar([{ nama: "orders", baris: [JUDUL, ...isi.map(baris)] }]);
    if (lembar.jenis === "tidak_dikenal") throw new Error();
    const dariNama = konversi(lembar, { skuDariNama: true });
    expect(dariNama.masalah).toEqual([]);
    expect(menurutSku(dariNama).Topi.unit).toBe(5);
  });

  it("mendaftar baris yang harga atau jumlahnya tidak terbaca", () => {
    const h = olah([{}, { no: "P2", jual: "gratis" }]);
    expect(h.produk[0].unit).toBe(1);
    expect(h.masalah).toEqual([{ jenis: "angka_tidak_terbaca", nama: "Tas", baris: 1, unit: 0 }]);
  });

  it("menandai harga yang kehilangan titik ribuan, misalnya 50.400 menjadi 50,4", () => {
    const h = olah([{}, { no: "P2", sku: "B", nama: "Topi", jual: 50.4 }]);
    expect(h.produk.map((p) => p.sku)).toEqual(["A"]);
    expect(h.masalah).toEqual([{ jenis: "angka_tidak_terbaca", nama: "Topi", baris: 1, unit: 0 }]);
  });

  it("bisa memakai pemetaan manual tanpa nomor pesanan", () => {
    const asing = kenaliLembar([{ nama: "x", baris: [["Kode", "Barang", "Qty", "Harga"], ["A", "Tas", 2, 5000], ["A", "Tas", 1, 5000]] }]);
    const h = konversi({ ...asing, jenis: "ekspor", peta: { sku: 0, nama: 1, jumlah: 2, harga_jual: 3 } });
    expect(h.produk[0]).toMatchObject({ sku: "A", unit: 3, pesanan: "2", harga_awal: 5000 });
  });

  it("tidak pernah membawa data pembeli", () => {
    const teks = JSON.stringify(olah([{}, { no: "P2", sku: "" }]));
    for (const rahasia of ["pembeli_rahasia", "081234567890", "Jalan Rahasia"]) expect(teks).not.toContain(rahasia);
  });

  it("membatasi 500 SKU dengan mengambil yang paling laku dan memberi tahu sisanya", () => {
    const h = olah(Array.from({ length: 503 }, (_, i) => ({ no: `P${i}`, sku: `S${i}`, n: i + 1 })));
    expect(h.produk).toHaveLength(500);
    expect(h.ringkasan.dilewati).toBe(3);
    expect(h.produk.some((p) => p.sku === "S0")).toBe(false);
  });
});

describe("berkas contoh", () => {
  const berkas = (nama: string) => new File([readFileSync(`../${nama}`)], nama.split("/").pop()!);

  it("menghasilkan angka yang sama dengan produk-contoh.json", async () => {
    const lembar = kenaliLembar(await bacaBerkas(berkas("sample-data/ekspor-pesanan-shopee.xlsx")));
    if (lembar.jenis === "tidak_dikenal") throw new Error("ekspor contoh tidak dikenali");
    const h = konversi(lembar);
    expect(h.masalah).toEqual([]);
    expect(h.ringkasan).toEqual({ baris: 1250, pesanan: 1169, pesananBatal: 37, dilewati: 0 });
    const hasil = menurutSku(h);
    expect(Object.keys(hasil)).toHaveLength(contoh.length);
    for (const { hpp, kemasan, iklan_total, biaya_retur_total, ...harapan } of contoh) {
      void [hpp, kemasan, iklan_total, biaya_retur_total];
      expect(hasil[harapan.sku]).toMatchObject(harapan);
    }
  });

  it("membaca CSV berpemisah titik koma", async () => {
    const csv = [JUDUL, baris({ n: 2 })].map((b) => b.join(";")).join("\r\n");
    const lembar = kenaliLembar(await bacaBerkas(new File(["\uFEFF" + csv], "ekspor.csv")));
    if (lembar.jenis === "tidak_dikenal") throw new Error();
    expect(konversi(lembar).produk[0]).toMatchObject({ unit: 2, harga_jual: 50000 });
  });

  it("membaca templat, termasuk HPP yang dikosongkan", () => {
    const judul = [
      "SKU",
      "Nama Produk",
      "Harga Awal",
      "Harga Jual",
      "Unit Terjual",
      "Jumlah Pesanan",
      "Voucher per Unit",
      "Unit Retur",
      "HPP",
      "Kemasan",
      "Total Iklan",
      "Total Biaya Retur",
    ];
    const lembar = kenaliLembar([
      {
        nama: "Produk",
        baris: [judul, ["A", "Tas", "55.000", 50400, 100, 90, "", "", "30.000", 1500, "300.000", ""], ["B", "Topi", 9000, 9000, 1, 1]],
      },
    ]);
    if (lembar.jenis !== "templat") throw new Error(lembar.jenis);
    const h = menurutSku(konversi(lembar));
    expect(h.A).toMatchObject({ harga_jual: 50400, pesanan: "90", hpp: 30000, iklan_total: 300000, voucher_unit: 0 });
    expect(h.B.hpp).toBeNull();
  });

  it("mendaftar SKU ganda di templat", () => {
    const judul = ["SKU", "Nama Produk", "Harga Awal", "Harga Jual", "Unit Terjual", "Jumlah Pesanan"];
    const lembar = kenaliLembar([{ nama: "Produk", baris: [judul, ["A", "Tas", 9000, 9000, 1, 1], ["A", "Tas", 9000, 9000, 1, 1]] }]);
    if (lembar.jenis !== "templat") throw new Error();
    const h = konversi(lembar);
    expect(h.produk).toHaveLength(1);
    expect(h.masalah).toEqual([{ jenis: "sku_ganda", nama: "A", baris: 1, unit: 0 }]);
  });

  it("templat yang diunduh dikenali", async () => {
    const lembar = kenaliLembar(await bacaBerkas(berkas("web/public/templat-nalaba.xlsx")));
    expect(lembar.jenis).toBe("templat");
  });

  it("menolak berkas yang bukan tabel dengan pesan yang jelas", async () => {
    await expect(bacaBerkas(new File(["%PDF-1.7 bukan tabel"], "laporan.pdf"))).rejects.toThrow(/xlsx|csv/i);
    await expect(bacaBerkas(new File([""], "kosong.csv"))).rejects.toThrow(/kosong/i);
  });
});
