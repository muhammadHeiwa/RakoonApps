# CLAUDE.md — RakoonApps

Aplikasi web toko jasa joki game. Fokus awal **Honkai: Star Rail (HSR)**, tetapi struktur harus bisa dipakai untuk game lain tanpa mengubah skema. Jika ada hal yang tidak tercantum di sini atau di `.claude/rules/`, tanyakan dulu, jangan menebak.

## Aturan detail (dimuat otomatis sesuai file yang dikerjakan)
- `.claude/rules/design.md`: brand RakoonApps, warna, tipografi, layout (file UI)
- `.claude/rules/database.md`: skema, konvensi SQL, view, trigger (file DB & services)
- `.claude/rules/discord.md`: integrasi tiket Discord + slash command (`/cek-pesanan`, `/pricelist`, `/progres`) lewat Interactions Endpoint `/api/discord/interactions`
- `.claude/rules/dependencies.md`: **daftar paket terlarang** dan kebijakan dependensi
- `.claude/rules/deploy.md`: VPS, CI, cron

**Sebelum menambah atau meng-update dependensi apa pun, baca `package.json` dan `.claude/rules/dependencies.md` terlebih dahulu.**

## Pengguna
- **Owner**: semua akses admin + dashboard grafik penjualan/transaksi.
- **Admin**: master data, input order, pembayaran, log progres. Hanya 1 pengerja, tidak ada fitur assign worker.
- **Publik** (tanpa login): pricelist aktif, simulasi harga, cek pesanan.

## Aturan bisnis

### Produk
- Kategori berbentuk pohon tanpa batas kedalaman (`parent_id`), contoh `Exploring > Planet A`, lalu produk `Area 1`.
- `service_type`: `one_time`, `duration` (daily, per hari), `package` (bundling, isinya di `tb_package_item`, harga paket diatur manual). Isi paket tampil **sesuai urutan saat ditambahkan** (`tb_package_item.sort_order`), di master data, detail order, dan pricelist.
- `unit`: `item` atau `day`. Untuk `day`, `qty` = jumlah hari. "Daily" dan "Daily + Weekly Quest" adalah dua produk dengan harga per hari berbeda.
- `is_manual_price = 1` (joki build): `price` NULL, admin mengisi `unit_price` saat order.
- `min_qty`: contoh daily minimal 7 hari.
- `progress_tracking` (`none` / `daily` / `weekly`), dipilih di form produk "Pelacakan progres": `duration` selalu `daily`, `one_time` boleh `none` atau `weekly` (mis. Weekly Commission, qty = jumlah minggu), `package` selalu `none` (isi paketnya mengikuti produk masing-masing). Tidak bisa diubah setelah produk punya log progres.
- **Rolling patch**: produk dengan `patch_id` dinonaktifkan saat patch berganti, lalu disalin menjadi produk baru untuk patch baru. Produk dengan `patch_id` NULL tidak tersentuh. Deskripsi ikut disalin, **`image_url` tidak** (produk patch baru tanpa gambar).
- **Urutan tampil**: kategori memakai `tb_category.sort_order`, produk di dalam kategori memakai `tb_product.sort_order` (kecil lebih dulu, seri menurut nama). Diatur admin/owner di Master data (drag & drop native, tanpa dependensi). Produk baru atau yang pindah kategori ditaruh paling bawah; rolling patch menyalin urutan.
- **Hapus & arsip** (hanya untuk data nonaktif):
  - Kategori nonaktif yang cabangnya (sub-kategori + produk) **belum punya transaksi** dihapus permanen bersama seluruh isinya dan isi paketnya, dalam satu transaksi. Ditolak bila ada produk di cabang itu yang menjadi isi paket di luar cabang.
  - Kategori/produk nonaktif yang **sudah punya transaksi** tidak boleh dihapus (riwayat order, laporan, dashboard masih memakainya) → **diarsip** (`archived_at`). Arsip kategori mencap kategori, sub-kategori, dan produknya dengan waktu yang sama; pulihkan membuka cap yang sama (tetap nonaktif).
  - Data diarsip disembunyikan di Master data (kecuali "Tampilkan arsip"), tidak bisa diaktifkan sebelum dipulihkan, dan tidak bisa dipilih sebagai kategori/induk baru. Riwayat order dan laporan tidak berubah.
- **Deskripsi & gambar produk** tampil di pricelist: kartu menampilkan gambar (`tb_product.image_url`, opsional, wajib `https://`, maks 500 karakter) + potongan deskripsi 2 baris; dialog detail menampilkan gambar dan deskripsi lengkap (baris baru dipertahankan).
- Belum ada diskon/promo.

### Order
- **Hanya admin yang input order.**
- Satu order bisa untuk beberapa akun game pelanggan yang sama (`tb_order_account`). Setiap baris detail menunjuk ke satu akun.
- Nama dan harga produk **disalin** ke `tb_order_detail` saat order dibuat.
- Paket **dipecah**: 1 baris paket (berisi harga) + baris anak per isi paket (`parent_detail_id`, `unit_price` = 0).
- `total_price` dihitung ulang dari jumlah `subtotal` setiap kali detail berubah.
- `estimated_completion` diisi manual oleh admin.
- **Username TikTok** (opsional) disimpan di `tb_customer.tiktok_username` tanpa spasi dan awalan `@`, huruf kecil (`src/lib/tiktok.ts`), index biasa (bukan UNIQUE). Di Input order terisi otomatis dari pelanggan lama; nilai baru memperbarui `tb_customer`, field kosong tidak menghapus nilai lama. Tampil di kartu Ringkasan detail order dan di Master data > Pelanggan (hanya tampil & cari).
- **Kontak pelanggan** = identitas pelanggan: **nomor** (WhatsApp atau nomor unik lain) **atau** email di `tb_customer.contact_value` (UNIQUE), `contact_type` (`number` / `email`, label UI "Nomor" / "Email") ditentukan otomatis. Normalisasi satu tempat di `src/lib/contact.ts`, dipakai input order dan cek pesanan: berisi `@` → email valid, huruf kecil; selain itu nomor → spasi, `-`, `+`, titik, dan kurung dibuang, sisanya harus angka 5–20 digit, **awalan tidak diubah** (`62…` dan `08…` dianggap nomor berbeda).
- **Akun Discord per order**: identitas pelanggan tetap kontaknya (nomor/email); Discord hanya jalur komunikasi yang bisa berganti.
  - Akun Discord disimpan di `tb_order` (`discord_user_id`, `discord_username`). `tb_customer.discord_id` hanya nilai default (akun yang terakhir dipakai), tidak UNIQUE.
  - Satu order memakai satu akun Discord untuk semua tiket akun game-nya. Tiket dibuat untuk `tb_order.discord_user_id`.
  - Input order: Discord terisi otomatis dari default pelanggan dan bisa diganti. Checkbox "Jadikan akun Discord utama pelanggan" (default aktif) memperbarui `tb_customer` dalam transaksi yang sama. Pelanggan baru langsung memakai akun order sebagai default; Discord yang dikosongkan tidak menghapus default.
  - Discord User ID 17–20 digit, opsional saat simpan order, wajib sebelum tiket bisa dibuat. Bisa diubah di detail order selama order belum final, kecuali saat ada tiket terbuka.
- **`order_code`**: `KRD{yyyymmdd}{urutan order hari itu 3 digit}{5 karakter acak A-Z0-9}`, contoh `KRD20261213001ANB9P`. Tanggal zona Asia/Jakarta, urutan dihitung dalam transaksi dengan lock (ulangi jika bentrok UNIQUE), karakter acak dari `crypto`.

### Status
- Order: `pending_payment` → `paid` → `in_progress` → `completed`, atau `cancelled`.
- Upload bukti pembayaran otomatis menjadikan order `paid` lewat trigger DB `trg_payment_after_insert`. **Jangan duplikasi logika ini di aplikasi.**
- Perubahan status lain dilakukan manual oleh admin.
- Item: `queued`, `in_progress`, `completed`, `cancelled`.

### Pembayaran
- Bayar penuh, tanpa DP, 1 pembayaran per order. Metode `qris` / `bank_transfer`.
- Pembayaran gagal → order dibatalkan.
- Bukti: gambar maks **10 MB**, dikonversi ke WebP dengan `sharp`, disimpan di folder privat di luar `public/`, hanya bisa dibuka lewat route yang mengecek session admin.
- File bukti dihapus cron setelah **40 hari** (`proof_path` = NULL, `proof_deleted_at` diisi). Record pembayaran tetap disimpan.

### Log progres
- Item dengan `progress_tracking` `daily` atau `weekly` (termasuk isi paket) wajib punya tanggal mulai.
- **Harian**: satu baris `tb_progress_log` per item per tanggal, status `done` / `missed`, plus catatan. Item otomatis Selesai bila semua hari di periode tercatat (`done` + `missed`).
- **Mingguan**: slot = qty, minggu ke-n mulai `start_date + 7 × (n − 1)` (= `log_date`), `end_date = start_date + 7 × qty − 1`. Slot bisa dicatat setelah minggunya dimulai. Item otomatis Selesai bila slot `done` = qty; ada slot tercatat tapi belum lengkap → Dikerjakan. Minggu terlewat tidak menyelesaikan item.
- Setiap log menyimpan admin pencatat (`confirmed_by`) dan waktunya (`confirmed_at`). Admin tetap bisa mengubah status item manual.

### Kredensial akun game
- **Tidak pernah disimpan di database atau log.** Diberikan pelanggan di tiket Discord. Yang boleh disimpan: label akun, UID, server, `discord_ticket_id`.

## Stack
- Node.js LTS terbaru, **Next.js** (App Router) + **TypeScript** strict, **pnpm**.
- **MySQL 8** (development: MySQL lokal/XAMPP) + **Drizzle ORM** (`mysql2`). Skema diambil dari DB yang sudah ada (`drizzle-kit pull`).
- Auth admin dibuat sendiri: bcrypt + session cookie terenkripsi (iron-session/jose). Jangan pakai NextAuth/Better Auth.
- UI: Tailwind + shadcn/ui, TanStack Table, react-hook-form + zod, lucide-react, chart ringan (Recharts), file Excel dengan **exceljs** (server saja).
- Server Actions untuk mutasi, Route Handlers untuk file bukti.

```
src/
  app/(public)/      # pricelist + simulasi, cek pesanan
  app/admin/         # dashboard, orders, input order, master data
  app/api/           # route handlers
  components/        # komponen bersama (shadcn di components/ui)
  server/db/         # koneksi + skema Drizzle
  server/discord/    # klien Discord REST
  server/services/   # logika bisnis (order code, total, rolling patch)
  lib/               # format, validasi zod
database/db_toko_joki.sql
```

## Fitur dan urutan pengerjaan
Prioritas pertama:
1. Admin – Master data: game & patch, kategori (pohon), produk, isi paket, rolling patch.
2. Admin – Input order & pembayaran: pelanggan (cari via nomor / email), banyak akun per order, item (harga manual, qty hari, paket dipecah), total, estimasi, upload bukti.
3. Admin – Log progres: kalender per item harian, daftar slot per item mingguan.
4. Publik – Pricelist dari `view_active_pricelist` + kalkulator simulasi harga (hanya di browser).
5. Publik – Cek pesanan dengan kode order + nomor / email (keduanya harus cocok), dengan rate limit.

Menyusul: dashboard owner (grafik harian/bulanan, pesanan terbaru, produk terlaris), tiket Discord, cron retensi bukti, laporan tugas kuliah.

Laporan Excel (owner): `/admin/laporan` → Route Handler `/api/reports/xlsx` (cek session + role owner sendiri, karena `/api` tidak dijaga `proxy.ts`). Filter rentang tanggal pesan (bawaan bulan berjalan, maks. 366 hari) + status (bawaan semua kecuali `cancelled`). Sheet: Ringkasan, Transaksi, Detail penjualan (tanpa baris isi paket), Pendapatan harian, Pendapatan bulanan (keduanya per tanggal bayar, order batal tidak dihitung, filter status tidak berlaku), Produk terlaris, Pelanggan, Progres (item harian/mingguan termasuk isi paket, item batal tidak ikut: target = qty, selesai, terlewat, belum dicatat). Uang berupa angka `"Rp"#,##0`, tanggal berupa tanggal Excel asli (jam dinding Asia/Jakarta). **Jangan masukkan** `notes`, `proof_path`, `discord_ticket_id`, `password_hash`, atau isi pesan Discord.

## Format
- Zona waktu **Asia/Jakarta** di semua tempat.
- Data/teknis: `yyyy-MM-dd HH:mm:ss` → `2026-12-13 10:22:39`.
- Label UI: `d MMMM yyyy, HH:mm:ss`, bulan bahasa Inggris → `13 December 2026, 10:22:39`.
- Rupiah: `Rp10.000`.
- Semua format lewat helper `src/lib/format.ts`.

## Keamanan umum
- Validasi semua input dengan zod di server.
- `/admin/*`, file bukti, dan unduhan laporan dilindungi session. Dashboard dan Laporan hanya untuk role `owner`.
- Cookie session `httpOnly`, `secure`, `sameSite=lax`.
- Jangan me-log token, password, atau bukti pembayaran.

## Environment
```
DATABASE_URL=mysql://root@localhost:3306/db_toko_joki
SESSION_SECRET=
DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=
DISCORD_TICKET_CATEGORY_ID=
DISCORD_ADMIN_ROLE_ID=
DISCORD_APPLICATION_ID=
DISCORD_PUBLIC_KEY=
PROOF_STORAGE_DIR=./storage/proofs
APP_TIMEZONE=Asia/Jakarta
```
Nilai selain `DATABASE_URL` diisi pemilik. Sediakan `.env.example` dan pastikan `.env*` ada di `.gitignore`.

## Cara kerja
- Kerjakan sesuai urutan fitur. Selesaikan dan uji satu fitur sebelum lanjut.
- Commit kecil dengan pesan jelas. Jangan push tanpa diminta.
- Jangan mengubah aturan bisnis, skema, atau token desain tanpa persetujuan. Jika bertentangan dengan permintaan baru, tanyakan dulu.
- UI nantinya akan diubah pemilik sendiri, jadi buat komponen sederhana, mudah dibaca, dan memakai token.
