# Leryn POS

Aplikasi POS (Point of Sale) untuk restoran, dibangun dengan Next.js (App Router), MongoDB, Apollo/GraphQL, dan Tailwind CSS. Mendukung operasi offline-first untuk kasir dan waitress di jaringan lokal.

## Fitur

- **Manajemen pesanan**: order per meja, split bill per kursi (seat), draft order, promo, pajak & service charge.
- **Pembayaran**: tunai (cash drawer per shift) dan QRIS via Midtrans Snap (webhook untuk settlement, expire, deny, cancel).
- **Kitchen Display System (KDS)**: papan dapur dengan auto-refresh polling + notifikasi suara saat order baru masuk, termasuk order offline yang disinkronkan waitress.
- **Offline-first**: waitress dan kasir tetap bisa membuat order saat internet mati (IndexedDB), lalu tersinkron otomatis saat online; relay LAN memindahkan order antar perangkat tanpa internet.
- **Inventori**: batch bahan baku, resep menu, pengurangan stok atomik, ketersediaan menu otomatis mengikuti stok.
- **Shift**: buka/tutup shift dengan kas awal dan rekap kas.
- **Laporan admin**: ringkasan pendapatan, tren harian, menu terlaris, breakdown metode pembayaran, HPP & laba kotor, ekspor CSV.
- **Multi-tenant**: akun, cabang (branch), dan peran admin/staff.

## Menjalankan

```bash
npm install
npm run dev
# atau produksi:
npm run build && npm start
```

Dev server berjalan di [http://localhost:3000](http://localhost:3000).

## Konfigurasi

Salin `.env.example` menjadi `.env`, lalu isi:

| Variabel | Keterangan |
| --- | --- |
| `MONGODB_URI` / `MONGODB_LOCAL` | Koneksi MongoDB (cloud / lokal) |
| `SESSION_SECRET` | Kunci sesi, wajib ≥16 karakter di produksi |
| `MIDTRANS_SERVER_KEY` / `MIDTRANS_CLIENT_KEY` | Kredensial Midtrans |
| `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` | Client key untuk Snap di browser |
| `NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION` | `true` untuk produksi, `false` (default) untuk sandbox |

Arahkan webhook Midtrans ke `https://<domain-anda>/api/midtrans/webhook`.

## Skrip

- `npm run dev` — dev server (webpack)
- `npm run build` — build produksi
- `npm run start` — jalankan hasil build
- `npm run lint` — ESLint

## Docker & rollback

Artifact produksi adalah satu image (`Dockerfile`, multi-stage, `output: "standalone"`, jalan sebagai user non-root `node`, HEALTHCHECK ke `/login`).

```bash
docker compose up -d --build     # app + mongod lokal
docker build -t leryn-pos:<tag> .  # image saja
docker tag leryn-pos:<tag> leryn-pos:previous   # sebelum deploy berikutnya
```

Rollback: hentikan container yang berjalan (`docker compose down` atau `docker stop`), lalu jalankan image tag sebelumnya — `docker run -p 3000:3000 --env-file .env leryn-pos:previous` atau ubah tag di compose menjadi `image: leryn-pos:previous`. Migrasi database tidak dipakai, jadi tidak ada langkah data yang perlu dibalik.

