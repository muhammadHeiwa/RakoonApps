---
paths:
  - "src/server/discord/**/*"
  - "src/app/admin/orders/**/*"
---

# Integrasi Discord

- Tidak ada proses bot terpisah. Next.js memanggil **Discord REST API** langsung (`@discordjs/rest` + `discord-api-types`) memakai `DISCORD_BOT_TOKEN`.
- Bot diundang ke server dengan izin *Manage Channels*, *View Channels*, *Send Messages*. Bot tampil offline, ini normal.
- Kode Discord hanya di `src/server/discord/` dan hanya dipanggil dari server.

Semua aksi dipicu admin dari panel:
1. **Buat tiket**: buat channel privat per akun pesanan di kategori `DISCORD_TICKET_CATEGORY_ID`. Yang bisa melihat hanya akun Discord order (`tb_order.discord_user_id`, bukan `tb_customer.discord_id`), role admin (`DISCORD_ADMIN_ROLE_ID`), dan bot. Tiket tidak bisa dibuat selama order belum punya `discord_user_id`. Simpan channel id ke `tb_order_account.discord_ticket_id`.
2. **Kirim update / broadcast progres**: admin menulis pesannya sendiri, aplikasi mengirim ke channel tiket. Mention pelanggan memakai `tb_order.discord_user_id`. Bisa juga dari form log progres ("Kirim juga ke tiket Discord").
3. **Tutup tiket**: hapus/arsipkan channel, lalu isi `tb_order_account.ticket_closed_at`.

Pengecualian otomatis (keputusan pemilik): **notifikasi self order baru** (`order-notify.ts`) ke channel admin `DISCORD_ORDER_NOTIFY_CHANNEL_ID` (kosong = mati), dikirim lewat `after()` setelah self order tersimpan; gagal kirim tidak membatalkan order. Embed: kode order, nama pelanggan, username Discord, game, item tingkat atas + qty, total, waktu pesan, tombol link ke `${DOMAIN_URL}/admin/orders/{id}`. **Tanpa UID game** dan tanpa mention. Order input admin tidak dikirim. Log satu baris JSON `self_order_notify` (order id, hasil, error). Bot butuh *View Channel*, *Send Messages*, *Embed Links* di channel itu.

Aturan:
- Channel tiket adalah tempat pelanggan memberikan kredensial login. **Aplikasi tidak pernah membaca, menyimpan, atau me-log isi pesan di channel tiket.**
- Isi pesan update/broadcast sepenuhnya ditentukan admin. Pengecualian (keputusan pemilik): saat tiket dibuat, bot otomatis mengirim pesan sambutan yang men-tag pelanggan, berisi kode order dan langkah cek status pesanan di `${DOMAIN_URL}/cek-pesanan`. Pesan dikirim sebagai embed.
- Tangani rate limit dan error Discord dengan pesan yang jelas di UI, tanpa menampilkan token.

## Slash command (Interactions Endpoint)
Pelanggan dan admin mengetik slash command di server toko; Discord mengirimnya ke `POST /api/discord/interactions` (Route Handler, runtime nodejs). Tetap tanpa proses bot/gateway. Env: `DISCORD_APPLICATION_ID`, `DISCORD_PUBLIC_KEY` (+ `DISCORD_GUILD_ID`, `DISCORD_ADMIN_ROLE_ID`).

Kode: `verify.ts` (tanda tangan), `commands.ts` (definisi, satu sumber untuk handler dan `scripts/register-commands.mjs`), `interactions.ts` (dispatcher), `handlers/` (satu file per command), query di `src/server/services/discord-commands.ts`.

Aturan endpoint:
- Baca body mentah (`request.text()`) sebelum parse. Verifikasi `X-Signature-Ed25519` + `X-Signature-Timestamp` dengan `node:crypto` (Ed25519, public key hex → JWK). Gagal, header kosong, atau timestamp selisih > 5 menit → 401 tanpa detail. **Jangan menambah library untuk ini.**
- PING (type 1) → `{type: 1}`. Command → langsung **type 5 (deferred)** dalam 3 detik, query dijalankan dengan `after()` lalu hasil dikirim `PATCH /webhooks/{application_id}/{token}/messages/@original` (token interaksi 15 menit, tanpa bot token). Autocomplete (type 4) dibalas langsung (type 8).
- Semua balasan ephemeral (flags 64) kecuali `/pricelist` dan `/gacha`, dan selalu `allowed_mentions: { parse: [] }`.
- Interaksi dari guild selain `DISCORD_GUILD_ID` ditolak.
- **Bot tidak membaca isi percakapan**; hanya menerima perintah yang sengaja diketik. **Jangan pernah me-log body interaksi** (berisi token interaksi dan opsi). Log hanya satu baris JSON `discord_interaction`: jenis, nama command, user id, hasil, durasi, nama error.
- Teks balasan bahasa Indonesia; tanggal & Rupiah lewat `src/lib/format.ts`, label status lewat `src/lib/status.ts`.

Command (cakupan guild, didaftarkan ulang dengan `node --env-file=.env scripts/register-commands.mjs` bila definisinya berubah):
1. `/cek-pesanan kode` — embed: kode, status, game, total, tanggal pesan, estimasi selesai, pembayaran, item per akun + statusnya (isi paket menjorok di bawah paketnya). Tanpa catatan, UID, bukti bayar, id tiket.
2. `/pricelist kategori` — kategori induk aktif (tidak diarsip) dari game aktif lewat **autocomplete**; produk dari `view_active_pricelist`, dikelompokkan per jalur kategori. Balasan publik; bila melebihi batas embed (10 embed / 6000 karakter) sisanya diganti link `DOMAIN_URL`.
3. `/progres` — hanya di channel tiket (`tb_order_account.discord_ticket_id = channel_id`), selain itu "Perintah ini hanya bisa dipakai di tiket pesanan." Menampilkan item harian & mingguan akun itu: periode, target, dikerjakan, terlewat, belum dicatat s/d hari ini.
4. `/gacha` — mini game tanpa database: satu gambar acak dari daftar hardcode `src/server/discord/gacha-pool.ts` (`name`, `imageUrl` https langsung ke file gambar, `rarity` opsional = kunci `GACHA_RARITIES` (10 tingkat: Common, Uncommon, Rare, Unique, Epic, Legendary, Mythic, Secret, Cosmic, Unfated; bintang 1–10 + warna embed; bawaan common), `description` opsional (maks ±1000), `chance` opsional = bobot relatif, bawaan 1; peluang = chance / total chance, dipilih dengan `crypto.randomInt`; chance ≤ 0 tidak pernah keluar). Balasan publik berupa embed: author = bintang + label rarity, judul = nama, deskripsi hadiah + baris pemanggil (tanpa ping), field "Peluang" (`formatPercent`), gambar, warna garis = warna rarity. Daftar kosong → "Hadiah gacha belum disiapkan…". Gambar boleh GIF; `imageUrl` berupa URL https atau path file di `public/gacha/` ("/gacha/x.gif", dilengkapi `DOMAIN_URL`). **Cooldown per user** `GACHA_COOLDOWN_SECONDS` (bawaan 60) disimpan di memori proses (pm2 1 instance, reset saat restart); dicek lewat `precheck` sebelum defer, kena cooldown → balasan langsung ephemeral "Coba lagi <t:…:R>", log `result: "cooldown"`. Mengubah daftar cukup deploy ulang, tidak perlu daftar ulang command.

Kepemilikan (`/cek-pesanan`, `/progres`): hanya akun Discord pesanan (`tb_order.discord_user_id`) atau anggota dengan role `DISCORD_ADMIN_ROLE_ID` (dari `member.roles` di payload). Selain itu balas **"Pesanan tidak ditemukan"**, sama persis dengan kode salah, supaya kode milik orang lain tidak bisa ditebak.
