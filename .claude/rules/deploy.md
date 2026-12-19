---
paths:
  - ".github/**/*"
  - "deploy/**/*"
  - "ecosystem.config.*"
  - "next.config.*"
  - "scripts/**/*"
---

# Deploy

- 1 VPS (4 GB RAM, 100 GB NVMe) berisi MySQL, aplikasi Next.js, dan file bukti pembayaran.
- Domain: subdomain dari domain pribadi pemilik (A record ke IP VPS).
- Nginx sebagai reverse proxy + SSL Let's Encrypt (certbot). pm2 menjalankan `next start` dengan output `standalone`.
- Build lewat **GitHub Actions**, hasilnya dikirim ke VPS. Jika bermasalah, build langsung di VPS (sediakan swap 2 GB).
- MySQL hanya mendengar di `localhost`, `innodb_buffer_pool_size` sekitar 1 GB.
- Folder bukti pembayaran (`PROOF_STORAGE_DIR`) di luar folder aplikasi supaya tidak terhapus saat deploy.
- Cron harian:
  1. `mysqldump` + salin folder bukti ke lokasi di luar VPS.
  2. Hapus file bukti yang lebih dari 40 hari, lalu update `tb_payment` (lihat `database.md`).
- Cron tiap jam: batalkan self order yang belum dibayar 24 jam (`scripts/cancel-unpaid-orders.ts`).
- Firewall ufw (port 22, 80, 443) dan fail2ban.
- Secret (token Discord, `SESSION_SECRET`, kredensial DB) disimpan sebagai GitHub Secrets / file `.env` di VPS, tidak pernah di-commit.
