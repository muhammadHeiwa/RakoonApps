/**
 * Daftar hadiah mini game /gacha (hardcode, tanpa database).
 *
 * Cara menambah: salin satu baris contoh, lalu isi:
 * - `name`        : judul hadiah.
 * - `imageUrl`    : gambar .png / .jpg / .webp / .gif (GIF tetap bergerak di Discord). Dua pilihan:
 *                   1. (disarankan) file di folder `public/gacha/` website ini, tulis "/gacha/nama-file.gif".
 *                      Link lengkap dibentuk dari DOMAIN_URL; ikut terdeploy bersama aplikasi.
 *                   2. link https LANGSUNG ke file gambar di hosting lain. Link Google Drive sering gagal
 *                      tampil / GIF tidak bergerak, jadi hindari.
 * - `rarity`      : (opsional, bawaan "common") salah satu kunci GACHA_RARITIES di bawah.
 * - `description` : (opsional) teks deskripsi hadiah, maks ±1000 karakter.
 * - `chance`      : (opsional, bawaan 1) bobot peluang, angka > 0, boleh desimal. Bukan persen dan tidak
 *                   harus berjumlah 100: peluang = chance / total chance semua hadiah.
 *                   Contoh chance 1, 9, 90 → 1%, 9%, 90%. Chance 1, 1, 2 → 25%, 25%, 50%.
 *
 * Setelah diubah, deploy ulang (tidak perlu daftar ulang command).
 */

/**
 * Jeda per user antar tarikan /gacha, dalam detik (0 = tanpa cooldown).
 * Disimpan di memori proses: ter-reset bila aplikasi di-restart / deploy ulang.
 */
export const GACHA_COOLDOWN_SECONDS = 60;

/**
 * Tingkatan rarity: label, jumlah bintang, dan warna garis embed (angka hex 0xRRGGBB).
 * Boleh ubah label/bintang/warna atau tambah tingkatan baru.
 */
export const GACHA_RARITIES = {
  common: { label: "Common", stars: 1, color: 0x9db0a8 }, // abu-abu
  uncommon: { label: "Uncommon", stars: 2, color: 0x4cc38a }, // hijau
  rare: { label: "Rare", stars: 3, color: 0x2563c9 }, // biru
  unique: { label: "Unique", stars: 4, color: 0x22d3ee }, // cyan
  epic: { label: "Epic", stars: 5, color: 0x8b5cf6 }, // ungu
  legendary: { label: "Legendary", stars: 6, color: 0xf2b35b }, // emas
  mythic: { label: "Mythic", stars: 7, color: 0xec4899 }, // pink
  secret: { label: "Secret", stars: 8, color: 0xe5e7eb }, // perak
  cosmic: { label: "Cosmic", stars: 9, color: 0x6366f1 }, // indigo
  unfated: { label: "Unfated", stars: 10, color: 0xef4444 }, // merah
} as const;

export type GachaRarity = keyof typeof GACHA_RARITIES;

export type GachaPrize = {
  name: string;
  imageUrl: string;
  rarity?: GachaRarity;
  description?: string;
  chance?: number;
};

export const GACHA_POOL: readonly GachaPrize[] = [
  // {
  //   name: "Hadiah langka",
  //   imageUrl: "https://contoh.com/langka.png",
  //   rarity: "legendary",
  //   description: "Hanya untuk yang beruntung!",
  //   chance: 1,
  // },
  // { name: "Hadiah biasa", imageUrl: "https://contoh.com/biasa.png", rarity: "common", chance: 99 },
];
