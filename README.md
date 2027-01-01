<p align="center">
  <img src="web/app/icon.svg" width="96" alt="Logo Nalaba">
</p>

# Nalaba

**Guard your profit. You make the call.**<br>
Jaga untungmu, kamu yang memutuskan.

Aplikasinya bisa dibuka di https://nalaba.vercel.app

Nalaba membantu penjual Shopee skala mikro dan kecil menjaga margin. Potongan di *marketplace* terdiri dari beberapa tarif yang bisa berubah, sehingga produk yang bulan lalu masih untung dapat jatuh di bawah target tanpa terlihat di laporan penjualan. Pada data contoh kami, tas seharga Rp50.400 turun dari margin 15,07% ke 12,07% hanya karena tarif gratis ongkir naik dari 6% ke 9%.

Penjual cukup menulis target, misalnya "margin 15%, naik maksimal 10%". Agen menghitung semua produk, mencari yang berada di bawah target, mencoba strategi harga, lalu menyusun usulan. Setelah itu agen berhenti dan menunggu. Harga di toko simulasi baru berubah ketika penjual menekan Setujui, dan toko Shopee yang asli tidak pernah disentuh.

![Layar usulan. Jejak kerja agen ada di kiri, usulan harga dengan tombol Setujui, Ubah, dan Tolak ada di kanan](docs/usulan.webp)

## Key Features

| Fitur | Yang dikerjakan |
| --- | --- |
| Impor dan konversi | Membaca ekspor pesanan Shopee berformat .xlsx atau .csv langsung di peramban, lalu meringkasnya menjadi satu baris per SKU tanpa pesanan batal. Jika judul kolomnya tidak dikenali, penjual mencocokkan kolom sendiri atau mengisi templat. |
| Diagnosis margin | Menghitung laba dan margin tiap produk setelah tarif, HPP, kemasan, iklan, dan retur, lalu menyebutkan penyebab margin yang rendah. |
| Simulasi strategi | Membandingkan pengurangan diskon dengan kenaikan harga awal di dalam batas penjual. Target yang mustahil dinyatakan mustahil beserta penghalangnya. |
| Pemeriksaan perubahan biaya | Menampilkan produk yang jatuh di bawah target ketika tarif berubah, dengan margin lama dan margin barunya. |
| Persetujuan dan riwayat | Menunggu penjual menyetujui, mengubah, atau menolak tiap usulan. Keputusannya tercatat, dan semua data bisa dihapus saat itu juga. |

Pembagian tugas antara agen, kode, dan penjual ditegakkan di kode. Model AI memahami kalimat target, memilih alat, dan menulis alasan untuk penjual. Harga, laba, dan margin dihitung oleh fungsi Python yang diuji, sehingga alasan yang memuat angka atau menyebut penyebab di luar hasil hitungan diganti dengan kalimat dari kode. Model juga tidak pernah menerima alat untuk mengubah harga. Alat itu hanya dijalankan oleh rute keputusan setelah penjual menyetujui, dan satu usulan hanya diterapkan sekali walaupun tombolnya ditekan dari dua tab.

Berkas penjualan dibaca di perangkat penjual. Nama, telepon, dan alamat pembeli tidak pernah dikirim karena server hanya menerima ringkasan per SKU. Layanan AI pihak ketiga menerima kalimat target dan angka ringkas dengan kode sementara seperti P1, tanpa nama produk maupun SKU. Setelah 48 jam data toko tidak bisa dibuka lagi, lalu dihapus dari database oleh pembersihan yang berjalan tiap jam.

Saat ini Nalaba belum terhubung ke API Shopee dan tidak memperkirakan perubahan penjualan. Semua simulasi memakai asumsi jumlah terjual tetap, dan harga yang disetujui dimasukkan sendiri oleh penjual di Seller Centre.

## Tech Stack

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Antarmuka | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Recharts, Motion | Halamannya dibuat statis sehingga cepat terbuka di ponsel |
| Konversi berkas | SheetJS dan Papa Parse di peramban | Berkas asli tidak perlu diunggah |
| API | Python 3.12, FastAPI, Pydantic, psycopg | Uang dihitung dengan bilangan bulat dan pecahan eksak |
| Agen | LangGraph dengan PostgresSaver | Agen bisa berhenti menunggu persetujuan, lalu dilanjutkan dari titik yang sama |
| Model | Gemini, kemudian NVIDIA NIM dan OpenRouter sebagai cadangan | Jika ketiganya gagal, usulan tetap disusun oleh kode |
| Database | Neon Postgres | Uji dan produksi memakai cabang yang terpisah |
| Penayangan | Vercel Services | Web dan API tayang sebagai satu aplikasi di satu domain |
| Pengujian | pytest, Vitest, Playwright | Alur penuh diuji di Chromium dan WebKit pada tujuh ukuran layar |

```mermaid
flowchart LR
  A["Peramban<br>membaca berkas"] -->|ringkasan per SKU| B["FastAPI"]
  B --> C["Mesin hitung<br>Python murni"]
  B --> D["Agen LangGraph"]
  D -->|memilih alat| C
  D <-->|angka ringkas| E["Gemini, NVIDIA,<br>atau OpenRouter"]
  D -->|usulan| F{"Penjual<br>memutuskan"}
  F -->|setujui| G["Toko simulasi"]
  F -->|tolak| H["Riwayat"]
  G --> H
```

TypeScript mengurus tampilan dan pembacaan berkas, sedangkan Python mengurus semua hitungan uang dan agen. Rumusnya hanya ada di `api/engine`. Tipe data di sisi TypeScript dibuat dari skema OpenAPI, sehingga perubahan di API langsung terlihat saat kompilasi.

## System Prerequisites

| Kebutuhan | Versi | Keterangan |
| --- | --- | --- |
| Node.js | 24 atau 26 | Kami mengujinya dengan versi 26.15 |
| Python | 3.12 | Sama dengan versi yang berjalan di Vercel |
| Git | Versi terbaru | Untuk mengambil kode |
| Vercel CLI | Versi terbaru, kami memakai 69.10 | Untuk mengambil *environment variable* dan menjalankan kedua layanan sekaligus |
| Postgres | 18 | Kami memakai Neon. Postgres biasa di komputer sendiri juga bisa |

## Environment Variables

| Nama | Wajib | Kegunaan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Alamat Postgres. Untuk Neon, pakai alamat *pooled*. |
| `GOOGLE_API_KEY` | Dianjurkan | Kunci Gemini API, penyedia model pertama. |
| `NVIDIA_API_KEY` | Tidak | Kunci NVIDIA NIM, dipakai saat Gemini gagal. |
| `OPENROUTER_API_KEY` | Tidak | Kunci OpenRouter, dipakai saat dua penyedia sebelumnya gagal. |
| `MODEL_GEMINI` | Tidak | Nama model pengganti. Bawaannya `gemini-3.5-flash-lite`. |
| `MODEL_NVIDIA` | Tidak | Nama model pengganti. Bawaannya `nvidia/nemotron-3-ultra-550b-a55b`. |
| `MODEL_OPENROUTER` | Tidak | Nama model pengganti. Bawaannya `nvidia/nemotron-3.5-super-vl:free`. |
| `CLEANUP_SECRET` | Di produksi | Rahasia untuk memanggil `/api/cleanup` dari GitHub Actions. |

Nilai rahasia hanya disimpan di *Environment Variables* Vercel, tidak pernah di repositori. Saat bekerja di komputer sendiri, API membaca `.env.local` dan `.env` di akar repositori. Keduanya diabaikan oleh Git, dan daftar nama variabelnya ada di `.env.example`. Jika semua kunci model kosong, agen tetap menghasilkan usulan dan memberi tahu bahwa penjelasannya ditulis templat.

## Getting Started

Ambil kodenya, lalu pasang kebutuhan kedua layanan. Perintah Python di bawah ditulis untuk Windows. Di macOS dan Linux, ganti `.venv/Scripts/python` dengan `.venv/bin/python`.

```bash
git clone https://github.com/Albatany/Nalaba.git
cd Nalaba/web
npm ci
cd ../api
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt
cd ..
```

Sambungkan foldernya ke proyek Vercel dan ambil variabelnya.

```bash
vercel link
vercel env pull .env.local
```

Tanpa akses ke proyek Vercel kami, salin `.env.example` menjadi `.env.local` lalu isi `DATABASE_URL` dengan alamat Postgres milikmu. Tabelnya dibuat sendiri oleh aplikasi pada permintaan pertama. Setelah itu jalankan kedua layanan.

```bash
vercel dev
```

Aplikasi terbuka di http://localhost:3000. Di Windows, Vercel CLI membuat *symlink* yang hanya diizinkan jika Developer Mode aktif. Jika tidak ingin mengaktifkannya, jalankan API dan web di dua terminal. Web meneruskan `/api` ke porta 8000 tanpa pengaturan tambahan.

```bash
cd api
.venv/Scripts/python -m uvicorn main:app --port 8000
```

```bash
cd web
npm run dev
```

Jalankan uji API dari folder `api` dan uji web dari folder `web`. Uji API menulis ke database di `DATABASE_URL`, jadi arahkan ke database khusus pengembangan.

```bash
.venv/Scripts/python -m pytest
```

```bash
npm test
npx playwright install chromium webkit
npm run build
npm run e2e
```

## Usage Example

Contoh ini memperlihatkan apa yang terjadi ketika tarif ongkir naik. Buka aplikasi lalu tekan **Coba data contoh**. Nalaba memuat toko berisi 12 produk sintetis dan membuka layar Margin. Dengan tarif bawaan, 5 dari 11 produk yang bisa dihitung berada di bawah target 15%. Satu produk dilewati karena HPP kosong, dan layar itu menyediakan tautan untuk mengisinya.

Ubah tarif Gratis ongkir dari 6 menjadi 9, lalu tekan **Periksa dampak**. Tas kanvas polos dan Kotak makan bambu yang tadinya sehat kini ikut jatuh di bawah target.

![Layar Margin setelah tarif ongkir naik. Tujuh dari sebelas produk berada di bawah target dan dua produk baru saja jatuh](docs/margin.webp)

Tekan **Susun usulan harga**, tulis `margin 15%, naik maksimal 10%`, lalu tekan **Jalankan agen**. Jejak kerjanya muncul satu per satu. Agen mengurangi diskon lebih dulu, menaikkan harga awal untuk produk yang tidak punya diskon, kemudian mencoba strategi kedua untuk produk yang masih gagal. Hasilnya ada lima usulan yang menunggu keputusan. Dua produk lain dinyatakan tidak bisa mencapai target karena harga yang dibutuhkan melewati batas kenaikan 10%.

Tekan **Setujui** pada Tas kanvas polos. Harganya berubah dari Rp50.400 menjadi Rp52.600 dan marginnya naik ke 15,03%. Usulan lain bisa diubah harganya atau ditolak, dan semua keputusan tercatat di Riwayat. Setelah selesai, tombol **Hapus data saya** menghapus seluruh toko simulasi.

![Layar Riwayat dengan dua harga yang diterapkan dan satu usulan yang ditolak](docs/riwayat.webp)

Halaman Panduan di dalam aplikasi memperagakan alur yang sama dengan pointer yang bergerak sendiri.

## Demo Credentials

Nalaba tidak memakai akun, jadi tidak ada nama pengguna maupun kata sandi. Buka https://nalaba.vercel.app lalu tekan **Coba data contoh**. Setiap peramban mendapat toko simulasi sendiri selama 48 jam dan tidak bisa membuka toko pengunjung lain. Agen dapat dijalankan 10 kali per jam untuk tiap sesi dan tiap alamat IP.

## License & Acknowledgments

Kode Nalaba berlisensi MIT, lihat [LICENSE](LICENSE). © Nalaba 2027.

Nalaba dibuat oleh Muhammad Albar Al-Zaky, Muhammad Aziz Syah Dani, dan M.Farris Daffarindra untuk Tech League 2026 yang diadakan GDGoC IPB. Nalaba tidak berafiliasi dengan Shopee. Data contohnya sintetis, dan tarif bawaannya hanya ilustrasi.

| Pustaka | Lisensi |
| --- | --- |
| Next.js, React, Tailwind CSS, shadcn/ui, Radix UI, Recharts, Motion, Papa Parse | MIT |
| Lucide | ISC |
| SheetJS Community Edition, TypeScript, Playwright | Apache 2.0 |
| FastAPI, Pydantic, LangGraph, LangChain, pytest, Ruff, Vitest, openapi-typescript | MIT |
| Uvicorn | BSD 3 Clause |
| psycopg | LGPL 3.0 |
| TeX Gyre Heros | GUST Font License, salinannya ada di `web/public/huruf` |

Susunan beranda terinspirasi https://zirgg.web.id. Yang kami ambil hanya urutan bagiannya, tanpa menyalin teks, gambar, maupun kodenya.

Kami memakai Claude Code untuk membantu pembuatan kode, rancangan, dan dokumentasi. Masalah yang dipilih, aturan hitungan, batas wewenang agen, dan keputusan akhirnya ditetapkan oleh tim.
