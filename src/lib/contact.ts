/**
 * Kontak pelanggan: NOMOR (WhatsApp atau nomor unik lain) ATAU email; identitas pelanggan,
 * tb_customer.contact_value UNIQUE. Dipakai input order, pencarian pelanggan, dan cek pesanan
 * publik supaya pencocokan selalu sama.
 *
 * - Berisi "@"  -> email valid, disimpan huruf kecil.
 * - Selain itu  -> nomor: spasi, -, +, titik, dan kurung dibuang; sisanya harus angka, 5–20 digit.
 *                  Awalan TIDAK diubah (keputusan pemilik): "62812…" dan "0812…" adalah nomor berbeda.
 */
import { z } from "zod";
import type { ContactType } from "./constants";

export type Contact = { type: ContactType; value: string };

export const CONTACT_TYPE_LABEL: Record<ContactType, string> = { number: "Nomor", email: "Email" };

export const NUMBER_MIN = 5;
export const NUMBER_MAX = 20;
export const NUMBER_RE = new RegExp(`^\\d{${NUMBER_MIN},${NUMBER_MAX}}$`);
/** Pemisah yang boleh diketik dan dibuang saat disimpan. */
const NUMBER_SEPARATORS = /[\s+\-().]/g;
export const CONTACT_MAX = 100;

/** "+62 812-3456-7890" -> "6281234567890"; "(0812) 3456.7890" -> "081234567890". Huruf tidak dibuang. */
export function normalizeNumber(input: string): string {
  return input.replace(NUMBER_SEPARATORS, "");
}

/** Normalisasi tanpa validasi (mis. untuk mencocokkan input yang sudah lolos skema). */
export function normalizeContact(input: string): Contact {
  const trimmed = input.trim();
  return trimmed.includes("@")
    ? { type: "email", value: trimmed.toLowerCase() }
    : { type: "number", value: normalizeNumber(trimmed) };
}

const emailSchema = z.email();

/** Validasi + normalisasi; hasilnya `{ type, value }`. */
export const contactSchema = z
  .string({ error: "Nomor / email wajib diisi." })
  .trim()
  .min(1, "Nomor / email wajib diisi.")
  .max(CONTACT_MAX, `Maksimal ${CONTACT_MAX} karakter.`)
  .transform((raw, ctx): Contact => {
    if (raw.includes("@")) {
      const value = raw.toLowerCase();
      if (!emailSchema.safeParse(value).success) {
        ctx.addIssue({ code: "custom", message: "Email tidak valid, mis. nama@contoh.com." });
        return z.NEVER;
      }
      return { type: "email", value };
    }
    const value = normalizeNumber(raw);
    if (!/^\d+$/.test(value)) {
      ctx.addIssue({ code: "custom", message: "Nomor hanya boleh berisi angka (atau isi email)." });
      return z.NEVER;
    }
    if (!NUMBER_RE.test(value)) {
      ctx.addIssue({ code: "custom", message: `Nomor ${NUMBER_MIN}–${NUMBER_MAX} digit.` });
      return z.NEVER;
    }
    return { type: "number", value };
  });
