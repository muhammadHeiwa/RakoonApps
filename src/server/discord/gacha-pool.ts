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
export const GACHA_COOLDOWN_SECONDS = 90;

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
    chance: 25,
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
    chance: 5.4,
  },
  {
    name: "KIRA PARTIAL TRUE FORM",
    imageUrl: "https://drive.google.com/uc?export=view&id=1Obh6JlBcxizI115AHZZvnAjk7vU6LuCD",
    rarity: "uncommon",
    description: "Sebagian sosok asli etmint",
    chance: 27,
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
    chance: 0.092,
  },
  {
    name: "PERTARUNGAN JALANAN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1alhLwEnPGLbsDGkSlqcCT20FKJVS12JU",
    rarity: "epic",
    description: "dua sahabat memperbutkan dodol nanas",
    chance: 3.071,
  },
  {
    name: "MASAKA!!! SEHARUSNYA INI TIDAK MUNCUL",
    imageUrl: "https://drive.google.com/uc?export=view&id=1wN8u6gGesb2wg-OyPbc4Hyl_xBkHZgYX",
    rarity: "secret",
    description: "FILE TERLARANG, HARAP SEGERA TAKEDOWN",
    chance: 0.000676767,
  },
  {
    name: "ADAM ALTEREGO YANG TERSEMBUNYI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1fGFxApVHQGjZRffTHmvt_CKXM91iVW0V",
    rarity: "epic",
    description: "Konon saat kamu bertemu dengannya, IQ kamu mines 1",
    chance: 0.89,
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
    imageUrl: "https://drive.google.com/uc?export=view&id=1dlu7YNEAquFpXCF0gbzZGHJz_BvmrMTr",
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
    chance: 50,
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
    chance: 0.0002141251,
  },
  {
    name: "PANCIMEN",
    imageUrl: "https://drive.google.com/uc?export=view&id=1Sg7QyD9WouXkc6alXa0LFybhssU98gVX",
    rarity: "legendary",
    description: "Hanya muncul sekali seumur hidup. Layak diabadikan!",
    chance: 0.09,
  },
  {
    name: "KOCOK KOCOK WANGI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1UVb8u1hv8hsSrzc0tLRxxiHg4vjcB4eu",
    rarity: "rare",
    description: "Momen aneh yang terekam kamera!",
    chance: 4.1225,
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
    chance: 3.676767,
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
    rarity: "mythic",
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
    imageUrl: "https://drive.google.com/uc?export=view&id=1cxS7av17t6MoR-lu9JfFDxPyq6ZqCN8q",
    rarity: "uncommon",
    description: "Abang-abangan aseli Bandung, member wajib sungkem kalo lewat!",
    chance: 10,
  },
  {
    name: "TIDOR PUN SEDAP NI!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1HQmvtqa7YZXZaeExEhQE3lzU6-L5YhmS",
    rarity: "uncommon",
    description: "Kapi tidur, besok skem orang lagi",
    chance: 10,
  },
  {
    name: "TERTANGKAP KAMU!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1Cfg2BOKYOGMy2k1s5cehSHUb7zX9x9sw",
    rarity: "uncommon",
    description: "Tante tante anaknya nonton vkp tante",
    chance: 15,
  },
  {
    name: "LAMARAN UNTUK USEP!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1wycR2pYc0GvVx0y0gZyk7YvL9o-aUFSL",
    rarity: "uncommon",
    description: "POV kamu lagi dilamar orang",
    chance: 19.1,
  },
  {
    name: "SOSOK RAJA KEGELAPAN!",
    imageUrl: "https://drive.google.com/uc?export=view&id=19EBvleIrQcofdUQneMayjrDDuXh0toDh",
    rarity: "rare",
    description: "Bzzt bzt error! error! error! err..",
    chance: 8.14,
  },
  {
    name: "AKHHHH JIMIHHHH!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1vVXV_7HBdNEowmPphOf1ZjSo0B7TwMQB",
    rarity: "rare",
    description: "Penampakan aseli musuh abadi Adudu",
    chance: 9.14,
  },
  {
    name: "IZIN KOMPE!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1B9IW09XdN1THK1Ihb2YCkHQ6LxZSYZhM",
    rarity: "rare",
    description: "Gunakan hadiah ini untuk membuka potensi level 10000",
    chance: 8.14,
  },
  {
    name: "MANUSIA YANG SUDAH TIDAK LUCU LAGI!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1XGHHRqFhBNm1qrLUW6omQQczav_GT2XU",
    rarity: "rare",
    description: "Wujud lama pria dengan volume suara 10 oktaf itu!",
    chance: 9.94,
  },
  {
    name: "BOCIL KEMATIAN!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1FixqttvyEvOg-m0JgXYsKNY9QG27MQE_",
    rarity: "legendary",
    description: "SOSOK YANG AKAN MENJADI DIKTATOT TERKEJAM SEPANJANG SEJARAH",
    chance: 0.084,
  },
  {
    name: "MEGANG APA TU BANG?",
    imageUrl: "https://drive.google.com/uc?export=view&id=1ObCxIf2VDzhrcQ6t1jqvBUIIsV3Seosf",
    rarity: "uncommon",
    description: "Kalo mesum jangan ditempat umum ya teman-teman! Nanti kepergok kayak abang ini",
    chance: 21.84,
  },
  {
    name: "SIAPA DIA SEBENERNYA?",
    imageUrl: "https://drive.google.com/uc?export=view&id=1dYdGCVQfZy9d-e7g1VgisXgHXxhVhSTN",
    rarity: "rare",
    description: "Jadi beliau ini Rapli atau Agus?",
    chance: 1.92,
  },
  {
    name: "WLEEEEEEEEE ZONK",
    imageUrl: "https://drive.google.com/uc?export=view&id=1F7fhax00vryEQXAUkpWJKZiQqkPGxtGk",
    rarity: "rare",
    description: "Jujur mukanya bikin ketawa tapi serem",
    chance: 9.99,
  },
  {
    name: "BUKTI HIDUP DI TEMPAT SULIT",
    imageUrl: "https://drive.google.com/uc?export=view&id=12ye-UP6XHIty_MP9lGP1r6O00uiAbMVr",
    rarity: "uncommon",
    description: "Ada 195 negara dan bro lebih memilih lahir di Indo..",
    chance: 16.88,
  },
  {
    name: "BLUBUB BLUBUB BLUB",
    imageUrl: "https://drive.google.com/uc?export=view&id=1uGityMRVoCAMhwdZ0f0yxwjp2SSYQi6U",
    rarity: "rare",
    description: "Gatau aku mah ikan",
    chance: 9.88,
  },
  {
    name: "KAMU KENA RAZIA!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1pOZC2FHTDOWDvuFS-KQZE8J4cxWhSX4h",
    rarity: "rare",
    description: "Berikan semua saldo bank dan ewallet ke member diatasmu!",
    chance: 7.78,
  },
  {
    name: "BANTING TULANG UNTUK KELUARGA!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1YihJvtGsCsaC8c3CterylVabYnZBls3T",
    rarity: "rare",
    description: "Pergi dicari, pulang dimarahi. Cintamu tak seberat muatanku!",
    chance: 9.78,
  },
  {
    name: "SELAMAT MENJALANI HARI!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1coV9wpoUl9yTcSfCAZIiMGyC8Ledz54g",
    rarity: "rare",
    description: "Lorem ipsum dolor sit amet consectetur adipisicing elit.",
    chance: 8.18,
  },
  {
    name: "BARK IF YOU'RE A GOOD BOY!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1tW-aCui2n0hbgs0wEICiwLzzkJuI_G5T",
    rarity: "rare",
    description: "guk guk gukguk gukk guk.",
    chance: 2.10,
  },
  {
    name: "BITE THEM SHAGGY!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1HLPirc0pE32sg0oVb8Fw8xnaTicJDuBc",
    rarity: "rare",
    description: "guk guk gukguk gukk guk.",
    chance: 1.98,
  },
  {
    name: "SLURPPPPPP",
    imageUrl: "https://drive.google.com/uc?export=view&id=1bvKKO2uW8OPaBDSJEZJ2Uhm2tQoWNe3G",
    rarity: "rare",
    description: "Ah enak banget bangkeeeeeeeeeeeee!",
    chance: 10.08,
  },
  {
    name: "CATBOY ASELI CAKEP BANGET",
    imageUrl: "https://drive.google.com/uc?export=view&id=1tCjeDHNxROvt7yIkTyKLUpaOUeJ-hawW",
    rarity: "epic",
    description: "POV moment ketika reaksi gua liat foto ini bilek!",
    chance: 0.078,
  },
  {
    name: "SIDE BY SIDE KUCING & KECOA",
    imageUrl: "https://drive.google.com/uc?export=view&id=1-3lw-Rt0gw7UHVh4KwqQcXfk6wJ3YZJV",
    rarity: "epic",
    description: "Bro say dia kembarannya",
    chance: 0.098,
  },
  {
    name: "LASER ASELI",
    imageUrl: "https://drive.google.com/uc?export=view&id=1zUz6NLyRP85L_uSVmFOvhfjbvNwotjEF",
    rarity: "epic",
    description: "AKU TERBAIK ORANG DIDUNIA!",
    chance: 3.018,
  },
  {
    name: "GINI DEK!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1CTncf_6gWTLjjSfDI_HHMOQyxGTQHWdo",
    rarity: "rare",
    description: "Jangan menilai orang dari luarnya aja, sarung gajah dibuka juga nggak ada gajahnya!",
    chance: 6.918,
  },
  {
    name: "KEMBARAN MOANA!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1NGmslU5jn3c9FJ-qdHRjuR_F8whefTcq",
    rarity: "rare",
    description: "Pencetus soundboard 'xixixixi'",
    chance: 8.918,
  },
  {
    name: "LAPANG FUTSAL!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1aHFC6OgIvhKY2sueriBx-MQGq5n5s6YR",
    rarity: "epic",
    description: "Rumahnya beda pondasi, jadi lol gua jir",
    chance: 1.018,
  },
  {
    name: "SENYUMKU MENJADI PULSA!",
    imageUrl: "https://drive.google.com/uc?export=view&id=1AY0kvv6mip0IMcd-ewWWBjeu4neBy2na",
    rarity: "rare",
    description: "Musuhnya boboboy cabang jawa",
    chance: 6.018,
  },
  {
    name: "BOBOBOY ELEMENT INDO!",
    imageUrl: "https://drive.google.com/uc?export=view&id=11TCk1dlUW9x_jKYIDbpG_Mgp6rVa1cfM",
    rarity: "rare",
    description: "Boboboy cabang jawa, musuhnya yang pala lonjong",
    chance: 6.018,
  },
  {
    name: "THE 1945",
    imageUrl: "https://drive.google.com/uc?export=view&id=1K22SFsSnf1XsCswoHhVdmrsJNCzqiDm2",
    rarity: "rare",
    description: "Konon suatu lagu populer terinspirasi dari foto ini",
    chance: 8.018,
  },
  {
    name: "KIRAHULK",
    imageUrl: "https://drive.google.com/uc?export=view&id=1vDop93rR2ErS2XUGw9k14o9S90REwzD4",
    rarity: "uncommon",
    description: "Pemuda Ciamis yang terkena radiasi gamma lalu akhirnya kehilangan kendali",
    chance: 28,
  },
];
