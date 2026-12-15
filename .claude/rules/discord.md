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

Aturan:
- Channel tiket adalah tempat pelanggan memberikan kredensial login. **Aplikasi tidak pernah membaca, menyimpan, atau me-log isi pesan di channel tiket.**
- Isi pesan update/broadcast sepenuhnya ditentukan admin. Pengecualian (keputusan pemilik): saat tiket dibuat, bot otomatis mengirim pesan sambutan yang men-tag pelanggan, berisi kode order dan langkah cek status pesanan di `${DOMAIN_URL}/cek-pesanan`. Pesan dikirim sebagai embed.
- Tangani rate limit dan error Discord dengan pesan yang jelas di UI, tanpa menampilkan token.
