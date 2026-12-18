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
  {
    name: "KIRABOY",
    imageUrl: "https://drive.google.com/uc?export=view&id=1uMnjlyjt_YBrr60inLfYQ9peO3bT3K8D",
    rarity: "uncommon",
    description: "Prime Kira fucek boy yang jarang orang tau!",
    chance: 10,
  },
  {
    name: "KIRAKUN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1VTHRWcoVPJykZFGp-OBjzzKfa2zF4KPt",
    rarity: "common",
    description: "Sosok OG! by usadaclaires",
    chance: 70,
  },
  {
    name: "KIRA OKOTSUSU",
    imageUrl: "https://drive.google.com/uc?export=view&id=1IScrjFOAcVe2VjT9X6LFqpnnMsiFi97O",
    rarity: "rare",
    description: "foto langka yang sudah ditelan bumi!",
    chance: 0.4,
  },
  {
    name: "KIRA PARTIAL TRUE FORM",
    imageUrl: "https://drive.google.com/uc?export=view&id=1Obh6JlBcxizI115AHZZvnAjk7vU6LuCD",
    rarity: "uncommon",
    description: "Sebagian sosok asli etmint",
    chance: 7,
  },
  {
    name: "KIRASUKE",
    imageUrl: "https://drive.google.com/uc?export=view&id=1OnovfKPamHrDybes3DHDTsOHOlsrOcNQ",
    rarity: "rare",
    description: "Wajah yang mungkin anda kenal",
    chance: 0.7,
  },
  {
    name: "BREAK YOUR LEGS",
    imageUrl: "https://drive.google.com/uc?export=view&id=1q5MMy1PHmHh7Jz8jp22GtBuvJbggyD9y",
    rarity: "epic",
    description: "Hanya dilakukan oleh profesional!",
    chance: 0.0002,
  },
  {
    name: "PERTARUNGAN JALANAN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1alhLwEnPGLbsDGkSlqcCT20FKJVS12JU",
    rarity: "epic",
    description: "dua sahabat memperbutkan dodol nanas",
    chance: 0.00001,
  },
  {
    name: "MASAKA!!! SEHARUSNYA INI TIDAK MUNCUL",
    imageUrl: "https://drive.google.com/uc?export=view&id=1wN8u6gGesb2wg-OyPbc4Hyl_xBkHZgYX",
    rarity: "secret",
    description: "FILE TERLARANG, HARAP SEGERA TAKEDOWN",
    chance: 0.000000001,
  },
  {
    name: "ADAM ALTEREGO YANG TERSEMBUNYI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1fGFxApVHQGjZRffTHmvt_CKXM91iVW0V",
    rarity: "epic",
    description: "Konon saat kamu bertemu dengannya, IQ kamu mines 1",
    chance: 0.0010,
  },
  {
    name: "SO IMUT LU MINT",
    imageUrl: "https://drive.google.com/uc?export=view&id=1gfdwFRAouI9JIrNoGf_oBu-GraPmBAo9",
    rarity: "common",
    description: "Bro berpikir dia Castorice",
    chance: 90,
  },
  {
    name: "KIRAKUN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1VTHRWcoVPJykZFGp-OBjzzKfa2zF4KPt",
    rarity: "common",
    description: "Sosok OG! by usadaclaires",
    chance: 70,
  },
  {
    name: "KIRAMIMIR",
    imageUrl: "https://drive.google.com/uc?export=view&id=1fYx8ySCGOGNg9sFPS92tQQgKD5DCznQp",
    rarity: "common",
    description: "Istirahat dan tidurlah sejenak wahai anak manusia!",
    chance: 60,
  },
  {
    name: "PANCIMEN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1Sg7QyD9WouXkc6alXa0LFybhssU98gVX",
    rarity: "legendary",
    description: "Hanya muncul sekali seumur hidup. Layak diabadikan!",
    chance: 0.2,
  },
  {
    name: "ATAS GUA HOMO",
    imageUrl: "https://drive.google.com/uc?export=view&id=1jyVY2hxmvsG-6BI0vgIXGvpgteXpb-_r",
    rarity: "common",
    description: "Itu orang kenapa dah",
    chance: 70,
  },
  {
    name: "MALAS",
    imageUrl: "https://drive.google.com/uc?export=view&id=1dIdtlmBriXYQbdWkMLppXuAT1Su34E8l",
    rarity: "common",
    description: "Stiker yang mungkin pernah anda spam",
    chance: 20,
  },
  {
    name: "NETANYAHU RAKOON DINASI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1VTHRWcoVPJykZFGp-OBjzzKfa2zF4KPt",
    rarity: "unique",
    description: "Sosok penggerak pasukan bayangan. Tolong para member agar berhati-hati",
    chance: 0.000051,
  },
  {
    name: "SAGE AGUNG",
    imageUrl: "https://drive.google.com/uc?export=view&id=1DSVXivc8d9c_YGtdssv3WE8DfDS9Q6Q7",
    rarity: "secret",
    description: "Sosok bijaksana yang hanya muncul untuk orang-orang terpilih!",
    chance: 0.00000000000000000000000000000001,
  },
  {
    name: "KOCOK KOCOK WANGI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1DSVXivc8d9c_YGtdssv3WE8DfDS9Q6Q7",
    rarity: "rare",
    description: "Momen aneh yang terekam kamera!",
    chance: 0.0025,
  },
  {
    name: "KIRANYIMENG",
    imageUrl: "https://drive.google.com/uc?export=view&id=1mOsAM4pYrrh1WbJXEkVnes926IaSMBOt",
    rarity: "uncommon",
    description: "Liat mukanya! Macam orang drunk 10 botol",
    chance: 25,
  },
  {
    name: "ALPHA & OMEGA",
    imageUrl: "https://drive.google.com/uc?export=view&id=13W5tka_lLMbnBRGMfseHtHbMzKDdtZwV",
    rarity: "rare",
    description: "Dua sosok yang tidak mungkin terpisahkan oleh burung",
    chance: 0.00000007,
  },
  {
    name: "SENAM TIRAMISU",
    imageUrl: "https://drive.google.com/uc?export=view&id=1ZOam2q6aXtGbQGpJfBIb7DEgs5B3YyUT",
    rarity: "uncommon",
    description: "Tarian pemanggil api!",
    chance: 25,
  },
  {
    name: "NICO NICO NIIII",
    imageUrl: "https://drive.google.com/uc?export=view&id=124zEK0EoQ3N_rPxr8SUH2g66uQdJHwiP",
    rarity: "uncommon",
    description: "Tarian pemanggil api!",
    chance: 25,
  },
  {
    name: "MAID FAV",
    imageUrl: "https://drive.google.com/uc?export=view&id=1uudbR3SmDaONXLqbUrjGQ2YySQl30gYV",
    rarity: "epic",
    description: "Maidnya acu!",
    chance: 0.00015,
  },
  {
    name: "CAELUS MULTIVERSE",
    imageUrl: "https://drive.google.com/uc?export=view&id=1dV28A9jwn4_EBSwB9beNhV27JCMMybvE",
    rarity: "common",
    description: "Ente yakin ini caelus?",
    chance: 15,
  },
  {
    name: "BRIGEZ ABADI",
    imageUrl: "https://media.discordapp.net/attachments/1497515652511043594/1583363006698496040/g20xvbf7h7.png?ex=6b261d36&is=6b24cbb6&hm=46d1687eb41405842948c16d1164916327a78118293c3be9b4b1a9e6435a8a4f&format=webp&quality=lossless",
    rarity: "common",
    description: "Abang-abangan aseli Bandung, member wajib sungkem kalo lewat!",
    chance: 10,
  },
  {
    name: "TIDOR PUN SEDAP NI!",
    imageUrl: "https://media.discordapp.net/attachments/1497515652511043594/1583363005754638468/a9m94atjvr.png?ex=6b261d36&is=6b24cbb6&hm=ae1559205d9acb3ffa5c621599d66583dd07cdc2bb86915b50c46939cfa95536&format=webp&quality=lossless",
    rarity: "common",
    description: "Kapi tidur, besok skem orang lagi",
    chance: 10,
  },
  {
    name: "TERTANGKAP KAMU!",
    imageUrl: "https://media.discordapp.net/attachments/1497515652511043594/1583363007633694730/27fpc90t4a.png?ex=6b261d36&is=6b24cbb6&hm=f7eb58f33ef1b5bee74b3ba87d2a69617ecc1db82c49e25528b12e314029d5ad&format=webp&quality=lossless",
    rarity: "common",
    description: "Tante tante anaknya nonton vkp tante",
    chance: 10,
  },
];
