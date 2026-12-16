#!/usr/bin/env bash
# Backup harian: mysqldump + folder bukti pembayaran, disalin ke luar VPS dengan rclone.
# Konfigurasi: <app>/shared/backup.env (lihat deploy/README.md). Kredensial DB: ~/.my.cnf
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/rakoonapps}"
# shellcheck source=/dev/null
source "$APP_DIR/shared/backup.env"
: "${BACKUP_REMOTE:?BACKUP_REMOTE belum diisi}" "${PROOF_STORAGE_DIR:?PROOF_STORAGE_DIR belum diisi}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/rakoonapps}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"

umask 077
FILE="$BACKUP_DIR/db_toko_joki-$(date +%Y%m%d-%H%M%S).sql.gz"
trap 'rm -f -- "$FILE.part"' EXIT

# .part dulu, supaya dump yang gagal di tengah tidak dianggap backup yang sah.
mysqldump --single-transaction --no-tablespaces --triggers db_toko_joki | gzip >"$FILE.part"
mv -- "$FILE.part" "$FILE"

rclone mkdir "$BACKUP_REMOTE/db"
rclone mkdir "$BACKUP_REMOTE/proofs"
rclone copy "$FILE" "$BACKUP_REMOTE/db"
rclone copy "$PROOF_STORAGE_DIR" "$BACKUP_REMOTE/proofs"

# Backup lama dihapus hanya setelah salinan baru berhasil. Bukti di luar VPS mengikuti
# masa simpan 40 hari; 41 agar file yang masih ada di VPS tidak dihapus lalu disalin ulang.
find "$BACKUP_DIR" -name 'db_toko_joki-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
rclone delete "$BACKUP_REMOTE/db" --min-age "${KEEP_DAYS}d"
rclone delete "$BACKUP_REMOTE/proofs" --min-age 41d

echo "[$(date '+%Y-%m-%d %H:%M:%S')] backup OK: $(basename "$FILE")"
