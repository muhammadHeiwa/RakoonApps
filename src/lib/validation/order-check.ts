import { z } from "zod";
import { isValidWhatsapp, normalizeWhatsapp } from "@/lib/phone";

/** KRD + yyyymmdd + urutan 3 digit + 5 karakter A-Z0-9 (lihat CLAUDE.md). */
export const ORDER_CODE_RE = /^KRD\d{11}[A-Z0-9]{5}$/;

export const orderCheckSchema = z.object({
  orderCode: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase().replace(/\s+/g, ""))
    .pipe(z.string().regex(ORDER_CODE_RE, "Format kode order tidak valid (contoh: KRD20261213001ANB9P).")),
  whatsappNumber: z
    .string()
    .trim()
    .max(30, "Nomor WhatsApp tidak valid.")
    .transform(normalizeWhatsapp)
    .refine(isValidWhatsapp, "Nomor WhatsApp tidak valid."),
});

export type OrderCheckInput = z.input<typeof orderCheckSchema>;
