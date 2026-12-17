/**
 * Kontak pelanggan: nomor WhatsApp ATAU email (identitas pelanggan, tb_customer.contact_value UNIQUE).
 * Dipakai input order, pencarian pelanggan, dan cek pesanan publik supaya pencocokan selalu sama.
 *
 * - Berisi "@"  -> email valid, disimpan huruf kecil.
 * - Selain itu  -> nomor HP: hanya digit (spasi, -, ., (), + boleh sebagai pemisah),
 *                  awalan 62 menjadi 0, awalan 8 menjadi 08, panjang 10–14 digit.
 */
import { z } from "zod";
import type { ContactType } from "./constants";

export type Contact = { type: ContactType; value: string };

export const CONTACT_TYPE_LABEL: Record<ContactType, string> = { whatsapp: "WhatsApp", email: "Email" };

/** 0 + 9–13 digit (total 10–14 digit). */
export const PHONE_RE = /^0\d{9,13}$/;
const PHONE_INPUT_RE = /^[\d\s+\-().]+$/;
export const CONTACT_MAX = 100;

/** "+62 812-3456-7890", "62812..." dan "0812 3456 7890" -> "081234567890". */
export function normalizePhone(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith("8")) digits = `0${digits}`;
  return digits;
}

/** Normalisasi tanpa validasi (mis. untuk mencocokkan input yang sudah lolos skema). */
export function normalizeContact(input: string): Contact {
  const trimmed = input.trim();
  return trimmed.includes("@")
    ? { type: "email", value: trimmed.toLowerCase() }
    : { type: "whatsapp", value: normalizePhone(trimmed) };
}

const emailSchema = z.email();

/** Validasi + normalisasi; hasilnya `{ type, value }`. */
export const contactSchema = z
  .string({ error: "Nomor WhatsApp / email wajib diisi." })
  .trim()
  .min(1, "Nomor WhatsApp / email wajib diisi.")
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
    if (!PHONE_INPUT_RE.test(raw)) {
      ctx.addIssue({ code: "custom", message: "Nomor WhatsApp hanya boleh berisi angka (atau isi email)." });
      return z.NEVER;
    }
    const value = normalizePhone(raw);
    if (!PHONE_RE.test(value)) {
      ctx.addIssue({ code: "custom", message: "Nomor WhatsApp 10–14 digit, mis. 081234567890." });
      return z.NEVER;
    }
    return { type: "whatsapp", value };
  });
