#!/usr/bin/env bash
# Mengaktifkan folder rilis tempat skrip ini berada, lalu mengecek aplikasi.
# Bila aplikasi tidak sehat, otomatis kembali ke rilis sebelumnya.
# Rollback manual: bash /var/www/rakoonapps/releases/<rilis-lama>/deploy/activate.sh
set -euo pipefail

RELEASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
APP_DIR="$(dirname "$(dirname "$RELEASE")")"
CURRENT="$APP_DIR/current"
KEEP_RELEASES=5

if [[ ! -f "$APP_DIR/shared/.env" ]]; then
  echo "File $APP_DIR/shared/.env belum ada." >&2
  exit 1
fi

start() {
  ln -sfn "$1" "$CURRENT"
  pm2 delete rakoonapps >/dev/null 2>&1 || true
  pm2 start "$1/deploy/ecosystem.config.cjs" >/dev/null
}

# Halaman utama membaca database, jadi sekaligus mengecek koneksi DB.
healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/ 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}

PREVIOUS=""
if [[ -L "$CURRENT" ]]; then PREVIOUS="$(readlink -f "$CURRENT" || true)"; fi

start "$RELEASE"
if ! healthy; then
  echo "Rilis $(basename "$RELEASE") tidak sehat. Cek: pm2 logs rakoonapps" >&2
  if [[ -n "$PREVIOUS" && -d "$PREVIOUS" && "$PREVIOUS" != "$RELEASE" ]]; then
    start "$PREVIOUS"
    if healthy; then
      pm2 save >/dev/null
      echo "Sudah kembali ke rilis $(basename "$PREVIOUS")." >&2
    else
      echo "Rilis sebelumnya juga tidak sehat." >&2
    fi
  fi
  exit 1
fi
pm2 save >/dev/null
echo "Rilis $(basename "$RELEASE") aktif."

# Sisakan beberapa rilis terbaru untuk rollback; rilis aktif tidak pernah dihapus.
find "$APP_DIR/releases" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +$((KEEP_RELEASES + 1)) |
  while IFS= read -r old; do
    if [[ "$old" != "$RELEASE" ]]; then rm -rf -- "$old"; fi
  done
