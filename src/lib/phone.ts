/**
 * Nomor WhatsApp disimpan dalam format lokal 08xx (sama dengan data contoh).
 * "+62 812-3456-7890", "62812..." dan "0812 3456 7890" -> "081234567890".
 * Dipakai juga oleh cek pesanan publik agar pencocokan konsisten.
 */
export function normalizeWhatsapp(input: string): string {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  digits = digits.replace(/\D/g, "");
  if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith("8")) digits = `0${digits}`;
  return digits;
}

/** 08 + 7–13 digit (total 9–15 digit). */
export const WHATSAPP_RE = /^08\d{7,13}$/;

export function isValidWhatsapp(normalized: string): boolean {
  return WHATSAPP_RE.test(normalized);
}
