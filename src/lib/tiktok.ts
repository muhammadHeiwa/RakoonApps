/**
 * Username TikTok pelanggan (opsional).
 * Disimpan tanpa spasi dan tanpa awalan "@", huruf kecil: " @Budi.HSR " -> "budi.hsr".
 * Username TikTok hanya berisi huruf, angka, titik, dan garis bawah.
 */
export function normalizeTiktok(input: string): string {
  return input.replace(/\s+/g, "").replace(/^@+/, "").toLowerCase();
}

export const TIKTOK_RE = /^[a-z0-9._]{1,50}$/;

export function isValidTiktok(normalized: string): boolean {
  return TIKTOK_RE.test(normalized);
}
