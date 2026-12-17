import { z } from "zod";
import { contactSchema } from "@/lib/contact";

/** KRD + yyyymmdd + urutan 3 digit + 5 karakter A-Z0-9 (lihat CLAUDE.md). */
export const ORDER_CODE_RE = /^KRD\d{11}[A-Z0-9]{5}$/;

export const orderCheckSchema = z.object({
  orderCode: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase().replace(/\s+/g, ""))
    .pipe(z.string().regex(ORDER_CODE_RE, "Format kode order tidak valid (contoh: KRD20261213001ANB9P).")),
  /** Nomor WhatsApp atau email yang dipakai saat memesan; normalisasi sama dengan input order. */
  contact: contactSchema,
});

export type OrderCheckInput = z.input<typeof orderCheckSchema>;
