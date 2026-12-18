/**
 * Daftar hadiah mini game /gacha (hardcode, tanpa database).
 *
 * Cara menambah: salin satu baris contoh, isi `name` (nama yang tampil) dan `imageUrl`
 * (link LANGSUNG ke file gambar https: .png / .jpg / .gif / .webp, bukan halaman Google Drive).
 * Setiap hadiah punya peluang yang sama. Setelah diubah, deploy ulang (tidak perlu daftar ulang command).
 */
export type GachaPrize = { name: string; imageUrl: string };

export const GACHA_POOL: readonly GachaPrize[] = [
  // { name: "Contoh hadiah", imageUrl: "https://contoh.com/gambar.png" },
];
