/**
 * Daftar hadiah mini game /gacha (hardcode, tanpa database).
 *
 * Cara menambah: salin satu baris contoh, lalu isi:
 * - `name`     : nama yang tampil.
 * - `imageUrl` : link LANGSUNG ke file gambar https (.png / .jpg / .gif / .webp), bukan halaman Google Drive.
 * - `chance`   : (opsional, bawaan 1) bobot peluang, angka > 0, boleh desimal. Bukan persen dan tidak
 *                harus berjumlah 100: peluang = chance / total chance semua hadiah.
 *                Contoh chance 1, 9, 90 → 1%, 9%, 90%. Chance 1, 1, 2 → 25%, 25%, 50%.
 *
 * Setelah diubah, deploy ulang (tidak perlu daftar ulang command).
 */
export type GachaPrize = { name: string; imageUrl: string; chance?: number };

export const GACHA_POOL: readonly GachaPrize[] = [
  // { name: "Hadiah langka", imageUrl: "https://contoh.com/langka.png", chance: 1 },
  // { name: "Hadiah biasa", imageUrl: "https://contoh.com/biasa.png", chance: 99 },
];
