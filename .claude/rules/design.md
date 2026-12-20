---
paths:
  - "src/app/**/*.tsx"
  - "src/app/**/*.css"
  - "src/components/**/*"
  - "src/styles/**/*"
  - "tailwind.config.*"
  - "components.json"
  - "public/brand/**/*"
---

# Desain UI — RakoonApps

## Brand
- Nama aplikasi: **RakoonApps**.
- Logo: maskot rakun berhoodie hijau memegang pena dan kertas, di depan lingkaran gradasi mint → biru. Wordmark "Rakoon" hijau tua, "Apps" biru, outline putih.
- File logo disediakan pemilik di `public/brand/rakoonapps-logo.png`. Buat versi ikon persegi untuk favicon/sidebar bila tersedia. **Jangan menggambar ulang maskot dengan SVG buatan sendiri.**
- Kesan: ramah, rapi, bisa dipercaya. Tema netral untuk game apa pun, tanpa ornamen khas HSR.

## Warna
Tema **hijau–biru** dengan gradasi brand sebagai aksen. Definisikan sebagai CSS variable (format shadcn), gunakan lewat token, jangan hex langsung di komponen.

| Token | Light | Dark | Kegunaan |
|---|---|---|---|
| `--background` | `#F5F8F7` | `#0C1311` | latar halaman |
| `--surface` / `--card` | `#FFFFFF` | `#141D1A` | kartu, panel, tabel |
| `--border` | `#DCE5E1` | `#26332E` | garis |
| `--foreground` | `#10201A` | `#E8F0EC` | teks utama |
| `--muted-foreground` | `#56665F` | `#9DB0A8` | teks sekunder |
| `--primary` | `#17734F` | `#4CC38A` | tombol utama, link, menu aktif |
| `--primary-foreground` | `#FFFFFF` | `#0C1311` | teks di atas primary |
| `--primary-soft` | `#E2F3EA` | `#173027` | latar chip/menu aktif |
| `--secondary` | `#2563C9` | `#6FA3F5` | aksi sekunder, info, grafik |
| `--secondary-soft` | `#E6EEFB` | `#182640` | latar badge info |
| `--accent-mint` | `#5CC6A8` | `#5CC6A8` | aksen dekoratif kecil |
| `--brand-gradient` | `linear-gradient(135deg, #2E9E6A 0%, #3BA7A0 45%, #2F6FD6 100%)` | sama | aksen brand |

Status (terpisah dari warna brand):
| Status | Light (bg / teks) | Dark (bg / teks) |
|---|---|---|
| Sukses / Selesai / Lunas | `#E2F3EA` / `#17734F` | `#173027` / `#4CC38A` |
| Info / Dikerjakan | `#E6EEFB` / `#1E54AD` | `#182640` / `#6FA3F5` |
| Peringatan / Menunggu bayar / Terlewat | `#FCEFD9` / `#8F5500` | `#3A2A12` / `#F2B35B` |
| Bahaya / Dibatalkan | `#FBE4E4` / `#A12B2B` | `#3A1818` / `#F08A8A` |
| Netral / Nonaktif / Antre | `#EDF1EF` / `#56665F` | `#1F2A26` / `#9DB0A8` |

Aturan:
- Gradasi brand hanya sebagai **aksen**: garis tipis di atas header publik, indikator menu aktif, batang grafik periode berjalan, dan **bulatan latar liquid glass** (lihat di bawah). Bukan latar halaman penuh yang pekat atau latar teks panjang.
- **Liquid glass (halus)**, publik + admin. Latar: 3 bulatan gradasi brand samar (`--glass-blob-1..3`) yang diam di tempat (`body::before`). Token di `globals.css`, dipakai lewat kelas Tailwind:
  - Kartu (`Card`, kartu produk, kartu pesanan): `bg-glass` + `shadow-glass` (garis terang tipis di tepi atas + bayangan lembut), tanpa blur.
  - Lapisan mengambang (header publik & admin, sidebar, bar sticky/bawah, dialog, sheet): `bg-glass-strong` + `backdrop-blur-xl backdrop-saturate-150`, border `border-glass-border`. Overlay dialog `bg-black/40` + blur tipis.
  - Tetap padat (`--surface`): input, select, tombol, chip filter, tabel/isi teks, tooltip grafik, toast. Badge status tetap memakai warna status.
  - `prefers-reduced-transparency: reduce` → semua token kaca kembali padat dan bulatan hilang.
- Teks wajib kontras ≥ 4.5:1 di kedua tema. Teks di atas gradasi hanya jika putih, tebal, dan ≥ 18px.
- Grafik: periode berjalan `--primary`, periode lain `--secondary` dengan opacity ~55%; tip ditumpuk di atasnya dengan `--accent-mint`.
- Mode terang & gelap wajib ada: default mengikuti sistem, toggle manual disimpan di cookie.

## Tipografi
- Heading & angka besar: **Nunito** 700–800 (selaras dengan wordmark yang membulat).
- Body & UI: **Inter** 400/500/600.
- Muat lewat `next/font/google`.
- Ukuran dasar 15px. H1 28–34px, judul kartu 16–18px, label 13px, badge 12px.

## Bentuk & komponen
- Radius: kartu 12px, input/tombol 8px, chip/badge 999px.
- Kartu: kaca `--glass`, border 1px `--glass-border`, `shadow-glass` (lembut, tanpa bayangan berat).
- Tombol utama `--primary`, sekunder outline `--border`, aksi positif kedua (mis. "+ Simulasi") outline `--primary`.
- Target sentuh minimal 44px di halaman publik.
- Ikon lucide-react, 16–20px. Tanpa emoji di UI.
- Status aktif/nonaktif di form memakai **switch** (`components/ui/switch.tsx`, Radix dari paket `radix-ui`), bukan checkbox; di form produk letaknya satu baris penuh tepat di atas tombol Simpan, dengan keterangan efeknya.

## Layout
- **Publik (mobile-first)**: header (logo + nama, menu Pricelist / Cek pesanan, toggle tema). Pricelist: banner pemilik `public/brand/rakoonapps-banner.png` (tampil utuh selebar kontainer, `h1` hanya untuk pembaca layar), chip filter kategori, kartu produk dalam grid `auto-fill minmax(240px, 1fr)` (gambar 16:9 di atas bila ada, deskripsi `line-clamp-2`; dialog detail: gambar + deskripsi lengkap; gambar gagal dimuat → kotak netral ikon `ImageOff`), panel simulasi di samping (desktop) atau di bawah/sheet (mobile). Kontainer maks 1200px.
- **Footer publik** (`components/public-footer.tsx`, kaca seperti header): logo + deskripsi singkat + menu, kolom "Contact person" (Discord admin/owner, ikon `Headset`), kolom "Komunitas" (Server Discord `UsersRound`, TikTok `Music2`, YouTube `MonitorPlay`), baris © + versi aplikasi (`version` di `package.json`). Semua link dari `src/lib/site-links.ts`, buka tab baru (`noopener noreferrer`), tinggi minimal 44px. Halaman dengan bar bawah tetap memberi atribut `data-bottom-bar` agar footer tidak tertutup di HP.
- **Admin (desktop-first)**: sidebar kiri 240–260px (logo, Dashboard [owner], Laporan [owner], Pesanan, Input order, Testimoni, Master data: Produk & kategori, Game & patch, Pelanggan, Admin) dan konten di kanan. Tetap bisa dipakai di tablet/HP: sidebar jadi drawer, tabel bisa digeser horizontal.
- **Laporan** (`/admin/laporan`, owner): kartu filter (dua input tanggal, checkbox status, tombol utama "Unduh Excel" dengan ikon unduh) + kartu "Isi file". Form GET biasa ke `/api/reports/xlsx`, tanpa JavaScript tambahan.
- **Log progres** (`/admin/progress`): kartu item menampilkan jenis (Harian/Mingguan). Item harian memakai kalender (ikon `CalendarDays`); item mingguan memakai daftar slot "Minggu 1 (18–24 Dec)" (ikon `ListChecks`) dengan badge Selesai/Terlewat, catatan, "Dicatat oleh … ", dan tombol Catat/Ubah yang membuka dialog log yang sama (opsi "Kirim juga ke tiket Discord"). Form produk punya pilihan "Pelacakan progres: Tidak ada / Harian / Mingguan".
- **Master data > Produk & kategori — hapus & arsip**: tombol "Tampilkan arsip / Sembunyikan arsip" (ikon `Archive`, outline) di header. Kategori nonaktif menampilkan ikon hapus (`Trash2`, merah) bila cabangnya belum punya transaksi, atau ikon arsip (`Archive`) bila sudah; dialog konfirmasi menyebut jumlah sub-kategori dan produk yang ikut. Kategori diarsip tampil dengan badge netral "Arsip" dan tombol pulihkan (`ArchiveRestore`) saja. Tabel produk: badge "Arsip", filter status "Diarsip", tombol "Arsipkan" (produk nonaktif yang pernah dipesan) dan "Pulihkan".
- **Master data > Pelanggan**: tabel (nama → link ke daftar pesanan pelanggan, UID game + tombol ubah `Pencil` yang membuka dialog, atau "Belum diisi", TikTok `@username`, Discord utama, jumlah pesanan, total belanja, pesanan terakhir) dengan kotak cari dan paginasi seperti daftar Pesanan.

- **Self order** (`checkout-dialog.tsx`): tombol utama "Pesan sekarang" di panel simulasi membuka dialog: ringkasan + data pelanggan → kode order + panel bayar (`payment-panel.tsx`: pilihan tip (`tip-picker.tsx`, chip radio), rincian + total transfer + salin, QR berlatar putih + simpan, form nominal & bukti). Panel yang sama tampil di Cek pesanan. "Pesan lewat Discord" menjadi tombol outline.
- **Testimoni**: modal di Cek pesanan (`testimonial-dialog.tsx`, rating = radio bawaan bergambar bintang 44px, warna `--primary`). "Kata mereka" (`testimonial-section.tsx`) di pricelist: di bawah panel simulasi (desktop, kolom kanan bisa digulir sendiri) atau di bawah daftar produk (HP); disembunyikan bila kosong. `/admin/testimoni`: tabel + filter stage/rating/status, tombol ikon tampilkan/sembunyikan (`Eye`/`EyeOff`) dan hapus.
- **Progres di Cek pesanan** (`order-progress.tsx`): kotak ringkasan dengan bar Harian / Mingguan + persen, lalu kartu per item (bar, periode, kalender atau daftar minggu yang bisa dibuka). Tampilan kalender, daftar minggu, dan bar ada di `components/progress/`, dipakai bersama panel admin.
- **Konfirmasi bukti**: chip "Perlu konfirmasi (n)" di daftar Pesanan; kartu Pembayaran di detail order menampilkan bukti, rincian Total pesanan + Tip = Total diharapkan, tombol Konfirmasi (dialog dengan koreksi tip) / Tolak.

## Referensi layar
Wireframe ada di canvas "Desain UI toko joki" (Pricelist + simulasi, Cek pesanan, Dashboard owner, Master data produk, Input order & pembayaran, Detail order & log progres).
**Gunakan hanya untuk struktur dan alur.** Warna biru `#2F5BEA`, font Space Grotesk, dan placeholder `[NAMA TOKO]` di canvas sudah usang. Ikuti file ini untuk tampilan.
