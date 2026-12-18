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
    chance: 1.4,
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
    chance: 5.7,
  },
  {
    name: "BREAK YOUR LEGS",
    imageUrl: "https://drive.google.com/uc?export=view&id=1q5MMy1PHmHh7Jz8jp22GtBuvJbggyD9y",
    rarity: "epic",
    description: "Hanya dilakukan oleh profesional!",
    chance: 0.92,
  },
  {
    name: "PERTARUNGAN JALANAN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1alhLwEnPGLbsDGkSlqcCT20FKJVS12JU",
    rarity: "epic",
    description: "dua sahabat memperbutkan dodol nanas",
    chance: 0.071,
  },
  {
    name: "MASAKA!!! SEHARUSNYA INI TIDAK MUNCUL",
    imageUrl: "https://drive.google.com/uc?export=view&id=1wN8u6gGesb2wg-OyPbc4Hyl_xBkHZgYX",
    rarity: "secret",
    description: "FILE TERLARANG, HARAP SEGERA TAKEDOWN",
    chance: 0.0676767,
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
    chance: 70,
  },
  {
    name: "CATBOY",
    imageUrl: "https://cdn.discordapp.com/attachments/1351041455380103220/1362764944734683258/piye.png?ex=6b25ce01&is=6b247c81&hm=8ab1507f1aa4a6a0b8ad98fa74d5f1feb283bb26abe0698730e2a7e2f5ad6ea0&",
    rarity: "uncommon",
    description: "Awas kena sruduk!",
    chance: 20,
  },
  {
    name: "KIRAMIMIR",
    imageUrl: "https://drive.google.com/uc?export=view&id=1fYx8ySCGOGNg9sFPS92tQQgKD5DCznQp",
    rarity: "common",
    description: "Istirahat dan tidurlah sejenak wahai anak manusia!",
    chance: 60,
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
    imageUrl: "https://drive.google.com/uc?export=view&id=1DjJ9O-iHaB6ozE8NcROnbBBA-MuCncyG",
    rarity: "unique",
    description: "Sosok penggerak pasukan bayangan. Tolong para member agar berhati-hati",
    chance: 0.9251,
  },
  {
    name: "SAGE AGUNG",
    imageUrl: "https://drive.google.com/uc?export=view&id=1DSVXivc8d9c_YGtdssv3WE8DfDS9Q6Q7",
    rarity: "secret",
    description: "Sosok bijaksana yang hanya muncul untuk orang-orang terpilih!",
    chance: 0.002141251,
  },
  {
    name: "PANCIMEN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1Sg7QyD9WouXkc6alXa0LFybhssU98gVX",
    rarity: "legendary",
    description: "Hanya muncul sekali seumur hidup. Layak diabadikan!",
    chance: 0.9,
  },
  {
    name: "KOCOK KOCOK WANGI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1UVb8u1hv8hsSrzc0tLRxxiHg4vjcB4eu",
    rarity: "rare",
    description: "Momen aneh yang terekam kamera!",
    chance: 0.1225,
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
    chance: 0.676767,
  },
  // {
  //   name: "SENAM TIRAMISU",
  //   imageUrl: "https://drive.google.com/uc?export=view&id=1ZOam2q6aXtGbQGpJfBIb7DEgs5B3YyUT",
  //   rarity: "uncommon",
  //   description: "Tarian pemanggil api!",
  //   chance: 25,
  // },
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
    chance: 0.00215,
  },
  {
    name: "CAELUS MULTIVERSE",
    imageUrl: "https://drive.google.com/uc?export=view&id=1dV28A9jwn4_EBSwB9beNhV27JCMMybvE",
    rarity: "uncommon",
    description: "Ente yakin ini caelus?",
    chance: 25,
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
  {
    name: "LAMARAN UNTUK USEP!",
    imageUrl: "https://cdn.discordapp.com/attachments/1351041455380103220/1420684123692859392/image.png?ex=6b259372&is=6b2441f2&hm=cd714c7ecb7299ccfa68bf1b85bcaf86602a5d0ce72a7d7b596084dfdd0276da&",
    rarity: "uncommon",
    description: "POV kamu lagi dilamar orang",
    chance: 9.1,
  },
  {
    name: "SOSOK RAJA KEGELAPAN!",
    imageUrl: "https://cdn.discordapp.com/attachments/1351041455380103220/1467731581375611204/image-57.png?ex=6b2558ce&is=6b24074e&hm=dc7f6f365eb4cc6de7752c54befa7b1bd28b6e37f50ef394f3190a62c4f61064&",
    rarity: "rare",
    description: "Bzzt bzt error! error! error! err..",
    chance: 1.14,
  },
  {
    name: "AKHHHH JIMIHHHH!",
    imageUrl: "https://cdn.discordapp.com/attachments/1351041455380103220/1495674660333944852/image.png?ex=6b257d53&is=6b242bd3&hm=5ef05873094fbb35dad46e31d30f13da81491b5b637a70747eefca8e591b99b8&",
    rarity: "rare",
    description: "Penampakan aseli musuh abadi Adudu",
    chance: 1.14,
  },
  {
    name: "IZIN KOMPE!",
    imageUrl: "https://media.discordapp.net/attachments/1351041455380103220/1521435622366117930/image.png?ex=6b259a97&is=6b244917&hm=47483823f81b8723ddd1ebb3bfd2a8e09459b16bb26a59dd4499c87e04366dec&format=webp&quality=lossless",
    rarity: "rare",
    description: "Gunakan hadiah ini untuk membuka potensi level 10000",
    chance: 3.14,
  },
  {
    name: "MASYAALLAH ADEK!",
    imageUrl: "https://media.discordapp.net/attachments/1351041455380103220/1533126767538343977/Screenshot_2026-06-20_205547.png?ex=6b25f2d1&is=6b24a151&hm=3071ef15d0e2ca3126b00de7eb80ec7ce6b8e00005c2c8acacfa5f73ec259745&format=webp&quality=lossless",
    rarity: "rare",
    description: "Wujud lama pria dengan volume suara 10 oktaf itu!",
    chance: 2.94,
  },
  {
    name: "BOCIL KEMATIAN!",
    imageUrl: "https://media.discordapp.net/attachments/1351041455380103220/1575383578152280144/image.png?ex=6b256e0a&is=6b241c8a&hm=920fbfbae816631f925643888b2734f02c98f13812b4abb49fa652f2389100c8&format=webp&quality=lossless",
    rarity: "legendary",
    description: "SOSOK YANG AKAN MENJADI DIKTATOT TERKEJAM SEPANJANG SEJARAH",
    chance: 0.084,
  },
];
