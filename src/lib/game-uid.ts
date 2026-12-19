/**
 * UID game utama = identitas pelanggan (tb_customer.game_uid, UNIQUE). Dipakai input order,
 * pencarian pelanggan, dan cek pesanan publik supaya pencocokan selalu sama.
 *
 * Spasi, "-", dan titik dibuang; sisanya harus angka, 5–20 digit.
 */
import { z } from "zod";

export const GAME_UID_MIN = 5;
export const GAME_UID_MAX = 20;
/** Batas ketikan di form (UID + pemisah). */
export const GAME_UID_INPUT_MAX = 40;
const GAME_UID_RE = new RegExp(`^\\d{${GAME_UID_MIN},${GAME_UID_MAX}}$`);

/** "800 123-456" -> "800123456". Huruf tidak dibuang. */
export function normalizeGameUid(input: string): string {
  return input.replace(/[\s\-.]/g, "");
}

export const gameUidSchema = z
  .string({ error: "UID game wajib diisi." })
  .max(GAME_UID_INPUT_MAX, `Maksimal ${GAME_UID_INPUT_MAX} karakter.`)
  .transform(normalizeGameUid)
  .pipe(
    z
      .string()
      .min(1, { error: "UID game wajib diisi.", abort: true })
      .regex(/^\d+$/, { error: "UID game hanya boleh berisi angka.", abort: true })
      .regex(GAME_UID_RE, `UID game ${GAME_UID_MIN}–${GAME_UID_MAX} digit.`),
  );
