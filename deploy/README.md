# Panduan deploy RakoonApps

Untuk VPS Ubuntu 24.04 (x86_64). Ganti `toko.example.com` dan `IP_VPS` dengan nilai sebenarnya. Perintah dijalankan sebagai user `deploy` (bukan root) kecuali disebut lain.

Alurnya: GitHub Actions menjalankan cek dan build, mengirim paket ke VPS, lalu `activate.sh` mengaktifkannya. Jika aplikasi tidak sehat, skrip kembali ke rilis sebelumnya.

```
/var/www/rakoonapps/
  current -> releases/<rilis aktif>
  releases/                 # 5 rilis terakhir
  shared/.env               # secret aplikasi
  shared/backup.env
  shared/logs/cron.log
/var/lib/rakoonapps/proofs  # bukti pembayaran, di luar folder aplikasi
/var/backups/rakoonapps     # dump database lokal
```

## 1. Server (sekali saja)

1. Arahkan A record subdomain ke IP VPS.
2. Sebagai root, buat user dan pasang paket:

   ```bash
   adduser --disabled-password --gecos "" deploy
   install -d -m 700 -o deploy -g deploy /home/deploy/.ssh   # isi authorized_keys dengan public key Anda
   timedatectl set-timezone Asia/Jakarta && systemctl restart cron
   apt update && apt install -y nginx mysql-server certbot python3-certbot-nginx ufw fail2ban rclone curl
   ```
3. Pasang Node.js 26 secara global (bukan lewat nvm, supaya terbaca oleh cron dan SSH) mengikuti petunjuk di nodejs.org, lalu `npm install -g pm2`.
4. Firewall:

   ```bash
   ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
   systemctl enable --now fail2ban
   ```
5. Folder:

   ```bash
   install -d -o deploy -g deploy /var/www/rakoonapps/{,releases,shared,shared/logs}
   install -d -m 700 -o deploy -g deploy /var/lib/rakoonapps /var/lib/rakoonapps/proofs /var/backups/rakoonapps
   ```
6. MySQL: buat `/etc/mysql/mysql.conf.d/rakoonapps.cnf`, lalu `systemctl restart mysql`.

   ```ini
   [mysqld]
   bind-address = 127.0.0.1
   mysqlx-bind-address = 127.0.0.1
   innodb_buffer_pool_size = 1G
   ```

## 2. Database (sekali saja)

> **Jangan jalankan `db_toko_joki.sql` di VPS.** File itu menghapus database lalu mengisi data contoh. Pakai `init-production.sql`, yang hanya berisi skema dan dua akun tanpa password.

Di komputer dev, buat file SQL-nya dan ekspor master data (game, patch, kategori, produk, isi paket). Pelanggan, order, dan admin dari dev tidak ikut.

```bash
pnpm build && pnpm release:package      # menghasilkan release/database/init-production.sql
/c/xampp/mysql/bin/mysqldump -u root --no-create-info --skip-triggers db_toko_joki \
  tb_game tb_patch tb_category tb_product tb_package_item | sed '/sandbox mode/d' > master-data.sql
scp release/database/init-production.sql master-data.sql deploy@IP_VPS:
```

Periksa isi `master-data.sql` sebelum dikirim; produk percobaan sebaiknya dihapus dulu. Lalu sebagai root di VPS:

```bash
mysql < /home/deploy/init-production.sql
mysql db_toko_joki < /home/deploy/master-data.sql
mysql
```

```sql
CREATE USER 'rakoon_app'@'localhost' IDENTIFIED BY 'PASSWORD_APP';
GRANT SELECT, INSERT, UPDATE, DELETE ON db_toko_joki.* TO 'rakoon_app'@'localhost';
CREATE USER 'rakoon_backup'@'localhost' IDENTIFIED BY 'PASSWORD_BACKUP';
GRANT SELECT, SHOW VIEW, TRIGGER ON db_toko_joki.* TO 'rakoon_backup'@'localhost';
```

Buat password dengan `openssl rand -hex 24` (tanpa karakter khusus, jadi aman di dalam URL).

## 3. Konfigurasi aplikasi (sekali saja)

`/var/www/rakoonapps/shared/.env`, lalu `chmod 600`:

```
DATABASE_URL=mysql://rakoon_app:PASSWORD_APP@localhost:3306/db_toko_joki
SESSION_SECRET=            # openssl rand -hex 32; jangan memakai nilai dari dev
DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=
DISCORD_TICKET_CATEGORY_ID=
DISCORD_ADMIN_ROLE_ID=
DISCORD_APPLICATION_ID=
DISCORD_PUBLIC_KEY=
DOMAIN_URL=https://toko.example.com
DISCORD_ORDER_NOTIFY_CHANNEL_ID=
PROOF_STORAGE_DIR=/var/lib/rakoonapps/proofs
APP_TIMEZONE=Asia/Jakarta
```

Nginx dan SSL (sebagai root, dari salinan `deploy/nginx.conf`):

```bash
cp nginx.conf /etc/nginx/sites-available/rakoonapps      # ganti server_name
ln -s /etc/nginx/sites-available/rakoonapps /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d toko.example.com
```

## 4. GitHub (sekali saja)

1. Buat repository **private**, lalu push branch `main`. Workflow CI langsung berjalan.
2. Buat key khusus deploy: `ssh-keygen -t ed25519 -f rakoon_deploy -N ""`. Tambahkan isi `rakoon_deploy.pub` ke `/home/deploy/.ssh/authorized_keys`.
3. Settings > Secrets and variables > Actions:

   | Secret | Isi |
   |---|---|
   | `VPS_HOST` | IP VPS |
   | `VPS_USER` | `deploy` |
   | `VPS_SSH_KEY` | isi file `rakoon_deploy` (private key) |
   | `VPS_KNOWN_HOSTS` | hasil `ssh-keyscan -t ed25519 IP_VPS`, cocokkan sidik jarinya dengan server |

Secret aplikasi tidak perlu ada di GitHub; semuanya di `shared/.env`.

## 5. Deploy

Actions > CI > **Run workflow** > branch `main` > centang **deploy**. Push biasa tidak pernah men-deploy.

Setelah deploy pertama, di VPS:

```bash
cd /var/www/rakoonapps
node --env-file=shared/.env current/scripts/set-admin-password.mjs owner
node --env-file=shared/.env current/scripts/set-admin-password.mjs admin
node --env-file=shared/.env current/scripts/check-discord.mjs
pm2 startup          # jalankan perintah sudo yang ditampilkan, agar hidup lagi setelah reboot
pm2 save
```

**Jika ada migrasi baru** di `database/migrations/`, backup lalu jalankan sebagai root **sebelum** deploy. `init-production.sql` sudah memuat semua migrasi yang ada saat file itu dibuat, jadi catat nomor migrasi terakhir ketika server dibuat dan jalankan hanya migrasi sesudahnya.

### Slash command Discord

Endpoint `https://toko.example.com/api/discord/interactions` sudah ikut aplikasi; tidak perlu proses bot.

1. Developer Portal > aplikasi bot > **General Information**: salin *Application ID* dan *Public Key* ke `shared/.env` (`DISCORD_APPLICATION_ID`, `DISCORD_PUBLIC_KEY`), lalu `pm2 restart rakoonapps --update-env`.
2. Pastikan bot diundang dengan scope **`bot` + `applications.commands`** (OAuth2 > URL Generator). Bot lama yang diundang hanya dengan `bot` perlu diundang ulang dengan URL baru; izin channel tidak berubah.
3. Isi **Interactions Endpoint URL** dengan `https://toko.example.com/api/discord/interactions`, lalu **Save**. Discord langsung mengirim PING dan permintaan bertanda tangan salah; penyimpanan hanya berhasil bila aplikasi membalas PONG dan menolak yang salah (401). Gagal disimpan = cek `DISCORD_PUBLIC_KEY`, aplikasi sudah di-restart, dan HTTPS aktif.
4. Daftarkan command dari **laptop** (folder proyek, `.env` berisi `DISCORD_BOT_TOKEN`, `DISCORD_APPLICATION_ID`, `DISCORD_GUILD_ID` yang sama dengan produksi):

   ```bash
   node --env-file=.env scripts/register-commands.mjs
   ```

   Ulangi hanya bila nama/opsi command di `src/server/discord/commands.ts` berubah. Daftar kategori `/pricelist` memakai autocomplete, jadi tidak perlu daftar ulang saat kategori berubah.
5. Uji di server Discord: `/cek-pesanan` dengan kode milik sendiri dan milik orang lain, `/pricelist` (pilih kategori dari autocomplete), `/progres` di dalam dan di luar channel tiket. Log ringkas tiap command: `pm2 logs rakoonapps | grep discord_interaction`.

## 6. Cron dan backup

1. `rclone config` sebagai user `deploy`: buat remote ke penyimpanan di luar VPS. Dump berisi data pelanggan, jadi bungkus dengan remote bertipe `crypt` (terenkripsi).
2. `/var/www/rakoonapps/shared/backup.env` (`chmod 600`):

   ```
   BACKUP_REMOTE=namaremote:rakoonapps
   PROOF_STORAGE_DIR=/var/lib/rakoonapps/proofs
   BACKUP_KEEP_DAYS=30
   ```
3. `/home/deploy/.my.cnf` (`chmod 600`):

   ```ini
   [mysqldump]
   user=rakoon_backup
   password=PASSWORD_BACKUP
   ```
4. Pasang isi `crontab.example` lewat `crontab -e`, lalu uji sekali secara manual:

   ```bash
   node --env-file=shared/.env current/scripts/cleanup-proofs.ts --dry-run
   bash current/deploy/backup.sh
   ```
5. Coba restore satu dump ke database lain. Backup yang belum pernah di-restore belum terbukti.

## Rollback

```bash
ls /var/www/rakoonapps/releases
bash /var/www/rakoonapps/releases/<rilis-lama>/deploy/activate.sh
```

Rollback tidak membatalkan migrasi database.

## Cek setelah deploy

- `https://toko.example.com` dan `/cek-pesanan` terbuka, HTTP dialihkan ke HTTPS.
- Login owner berhasil dan dashboard terbuka.
- Buat order percobaan, upload bukti, lalu buka buktinya. Order itu akan ikut tercatat, jadi batalkan setelahnya.
- `http://IP_VPS:3000` tidak bisa dibuka dari luar.
