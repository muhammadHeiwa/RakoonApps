import { z } from "zod";
import { gameUidSchema } from "@/lib/game-uid";

/** KRD + yyyymmdd + urutan 3 digit + 5 karakter A-Z0-9 (lihat CLAUDE.md). */
export const ORDER_CODE_RE = /^KRD\d{11}[A-Z0-9]{5}$/;

export const orderCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase().replace(/\s+/g, ""))
  .pipe(z.string().regex(ORDER_CODE_RE, "Format kode order tidak valid (contoh: KRD20261213001ANB9P)."));

export const orderCheckSchema = z.object({
  orderCode: orderCodeSchema,
  /** UID game utama pelanggan; normalisasi sama dengan input order. */
  gameUid: gameUidSchema,
});

export type OrderCheckInput = z.input<typeof orderCheckSchema>;
