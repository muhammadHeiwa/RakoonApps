---
paths:
  - "database/**/*"
  - "drizzle/**/*"
  - "drizzle.config.*"
  - "src/server/db/**/*"
  - "src/server/services/**/*"
---

# Database

File acuan: `database/db_toko_joki.sql` (14 tabel, 7 view, 1 trigger, contoh data HSR).

## Konvensi
- Tabel memakai prefix `tb_`, view memakai prefix `view_`.
- Nama tabel, kolom, dan nilai ENUM dalam **bahasa Inggris**. Isi data (nama produk, catatan, label) boleh bahasa Indonesia.
- Pada SQL mentah, **jangan pakai alias tabel**. Tulis nama tabel lengkap: `tb_product.product_id`, bukan `p.product_id`.
- Setiap perubahan skema ditulis sebagai file migrasi SQL baru di `database/migrations/` dan juga diterapkan ke `db_toko_joki.sql`.
- Koneksi MySQL memakai zona waktu `+07:00`.
- Operasi yang mengubah lebih dari satu tabel (order + akun + detail, rolling patch) dijalankan dalam satu transaksi.

## Tabel
- `tb_game`, `tb_patch`: game dan versi patch (status aktif).
- `tb_category`: pohon kategori (`parent_id`, `sort_order`, `archived_at` NULL = tidak diarsip).
- `tb_product`: `service_type`, `unit`, `price`, `is_manual_price`, `min_qty`, `estimated_hours`, `patch_id` (NULL = tidak ikut rolling), `sort_order` (urutan tampil di dalam kategori), `progress_tracking` `none` / `daily` / `weekly` (default `none`), `description`, `image_url` (URL gambar https, opsional, tidak disalin rolling patch), `archived_at` (NULL = tidak diarsip; arsip hanya untuk data nonaktif yang punya transaksi).
- `tb_package_item`: isi produk bertipe `package`, `sort_order` = urutan saat ditambahkan (item baru MAX + 1, ubah qty tidak memindahkan; dipakai di master data, pecahan order, pricelist; ikut disalin rolling patch).
- `tb_admin`: `role` `owner` / `admin`, `password_hash` bcrypt.
- `tb_customer`: `game_uid` UNIQUE `uq_customer_game_uid` (UID game utama = identitas pelanggan, angka saja 5–20 digit; NULL hanya untuk pelanggan lama dari sebelum migrasi 010 yang UID-nya belum dilengkapi admin). `discord_id` + `discord_username` hanya default (akun Discord terakhir dipakai), **tidak UNIQUE** (index biasa `idx_customer_discord`). `tiktok_username` opsional, tanpa `@`, huruf kecil, index biasa `idx_customer_tiktok`.
- `tb_order`: `order_code` unik, `admin_id` (NULL = self order pelanggan), `discord_user_id` + `discord_username` (akun Discord order ini, dipakai semua tiketnya), `total_price`, `estimated_completion`, `order_status`.
- `tb_order_account`: akun game per order, UID-nya opsional dan tidak UNIQUE (`account_label`, `game_uid`, `game_server`, `discord_ticket_id`, `ticket_closed_at`).
- `tb_order_detail`: salinan `product_name` & `unit_price`, `qty`, `subtotal` (kolom terhitung), `parent_detail_id` untuk isi paket, `detail_status`.
- `tb_payment`: satu per order, `amount` (selalu total order, tanpa tip), `tip_amount` (tip yang dikonfirmasi admin, CHECK ≥ 0), `proof_path`, `proof_deleted_at`, `uploaded_by`.
- `tb_payment_submission`: bukti dari pelanggan, `submission_status` `pending` / `approved` / `rejected`, `amount` (ketikan pelanggan = total order + tip), `tip_amount` (tip yang dinyatakan pelanggan), `reject_reason`, `reviewed_by` + `reviewed_at`. Maks. satu `pending` per order (dijaga aplikasi dengan lock `tb_order`). Saat disetujui, `proof_path` dipindah ke `tb_payment`.
- `tb_testimonial`: testimoni pelanggan, `UNIQUE(order_id, stage)`, `stage` `paid` / `completed`, `rating` 1–5 (CHECK), `comment` + `display_name` opsional (NULL = "Anonim"), `is_published` (default 0, moderasi admin).
- `tb_progress_log`: `UNIQUE(order_detail_id, log_date)`, status `done` / `missed`. Item mingguan: satu baris per minggu, `log_date` = awal minggu. `confirmed_by` (FK `tb_admin`, `ON DELETE SET NULL`) + `confirmed_at` diisi setiap log disimpan; log lama sebelum migrasi 005 bernilai NULL.
- `tb_customer_contact_backup`: hanya ada di database yang menjalankan migrasi 010 (nomor/email lama). Tidak dipakai aplikasi; dihapus manual setelah semua UID lengkap.

## Trigger
- `trg_payment_after_insert`: setelah `INSERT tb_payment`, order `pending_payment` menjadi `paid`. Aplikasi tidak perlu dan tidak boleh mengubah status ini secara manual saat upload bukti.

## View
- `view_active_pricelist`: produk aktif + jalur kategori (recursive CTE) + patch aktif + `description` + `image_url`. Sumber halaman pricelist publik.
- `view_order_check`: untuk cek pesanan publik (filter `order_code` + `game_uid` milik `tb_customer`).
- `view_ongoing_orders`: daftar kerja admin.
- `view_monthly_revenue`, `view_best_selling_products`, `view_customer_summary`: dashboard & laporan. `view_monthly_revenue`: `total_revenue` (penjualan tanpa tip) + `total_tip`.
- `view_duration_progress`: rekap `done_count` / `missed_count` per item dengan `progress_tracking IN ('daily','weekly')`, plus kolom `tracking` dan `target` (= qty).

## Query rutin
- Rolling patch: `UPDATE tb_product SET tb_product.is_active = 0 WHERE tb_product.patch_id = ?`, lalu salin produk ke patch baru.
- Retensi bukti: setelah file dihapus dari disk, `UPDATE tb_payment SET tb_payment.proof_path = NULL, tb_payment.proof_deleted_at = NOW() WHERE tb_payment.proof_deleted_at IS NULL AND tb_payment.payment_date < NOW() - INTERVAL 40 DAY`.
