# RakoonApps

Aplikasi web toko jasa joki game (fokus awal Honkai: Star Rail). Aturan proyek ada di `CLAUDE.md` dan `.claude/rules/`.

## Menjalankan di lokal

Prasyarat: Node.js LTS terbaru, pnpm 12+, MySQL 8 / MariaDB (XAMPP).

```bash
# 1. Database
mysql -u root < database/db_toko_joki.sql

# 2. Environment
cp .env.example .env          # lalu isi SESSION_SECRET (min. 32 karakter acak)

# 3. Dependensi (pengaturan keamanan ada di pnpm-workspace.yaml)
pnpm install
pnpm check:lockfile           # cek daftar paket terlarang

# 4. Password admin (hash di data contoh hanya placeholder)
pnpm admin:set-password owner
pnpm admin:set-password admin

# 5. Jalankan
pnpm dev                      # http://localhost:3000/admin
```

## Skrip

| Skrip | Fungsi |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm typecheck` / `lint` / `test` | TypeScript, ESLint, Vitest |
| `pnpm check:lockfile` | memeriksa `pnpm-lock.yaml` terhadap daftar paket terlarang |
| `pnpm admin:set-password <username>` | mengisi password admin (bcrypt) |
| `pnpm proofs:cleanup [--dry-run]` | menghapus bukti pembayaran yang lebih dari 40 hari (di VPS lewat cron) |
| `pnpm discord:check` | memeriksa konfigurasi Discord, hanya membaca |
| `pnpm release:package` | menyusun `release/` untuk VPS dari hasil `pnpm build` |
| `pnpm db:pull` | introspeksi skema (lihat catatan di bawah) |

## Bukti pembayaran

- Disimpan sebagai WebP di `PROOF_STORAGE_DIR` (default `./storage/proofs`, di luar `public/`), hanya bisa dibuka lewat `/api/proofs/[paymentId]` dengan session admin.
- `proof_path` di DB relatif terhadap folder itu, mis. `2026/12/KRD20261213001ANB9P-X7K2QD.webp`. Path di data contoh (`proofs/...`) hanya ilustrasi; filenya tidak ada.
- Saat produksi, arahkan `PROOF_STORAGE_DIR` ke folder di luar folder aplikasi (lihat `.claude/rules/deploy.md`).
- `next build` (output standalone) ikut menyalin `.env` yang ada saat build. Kirim hanya hasil `pnpm release:package` ke server; `.env` tidak disertakan di sana.

## Rate limit & Nginx

- Login admin (5 gagal / 15 menit per IP + username) dan cek pesanan publik (10 gagal / 15 menit per IP, 5 gagal / 15 menit per kode order) memakai rate limit di memori proses. Hitungan hilang saat aplikasi di-restart dan tidak dibagi antar proses: jalankan pm2 dengan 1 instance.
- IP dibaca dari `X-Real-IP`, lalu entri terakhir `X-Forwarded-For`. Nginx wajib menimpa header ini agar tidak bisa dipalsukan pengunjung:

  ```nginx
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  ```
- Jangan buka port aplikasi (3000) ke publik; akses hanya lewat Nginx.

## Deploy

Lihat [deploy/README.md](deploy/README.md).

## Tes

`pnpm test` menjalankan unit test dan tes integrasi. Tes integrasi membuat ulang database `db_toko_joki_test` dari `database/db_toko_joki.sql` dan menulis bukti ke folder sementara OS; database dev tidak disentuh.

## Catatan database

- Sumber kebenaran skema: `database/db_toko_joki.sql`. Perubahan skema → file baru di `database/migrations/` + terapkan juga ke file SQL utama.
- `src/server/db/schema.ts` dibuat dari `drizzle-kit pull` lalu dirapikan manual. Jangan pakai `drizzle-kit push/generate/migrate`.
- Pada MariaDB (XAMPP), `drizzle-kit pull` gagal membaca CHECK constraint (nama kolom `information_schema` huruf kecil) dan kehilangan primary key/UNSIGNED. Di MySQL 8 hal ini tidak terjadi. Hasil mentah pull ditulis ke `.drizzle-pull/` (tidak di-commit).
