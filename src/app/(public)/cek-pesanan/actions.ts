"use server";

import { orderCheckSchema } from "@/lib/validation/order-check";
import { getClientIp } from "@/server/client-ip";
import { checkRateLimit, hitRateLimit } from "@/server/rate-limit";
import { checkOrder, type OrderCheckResult } from "@/server/services/order-check";

export type OrderCheckState = {
  error?: string;
  fieldErrors?: { orderCode?: string; contact?: string };
  result?: OrderCheckResult;
  /** Kode yang dicari, untuk mengisi ulang form (kontak tidak dikembalikan). */
  orderCode?: string;
};

// Rate limit hanya menghitung pencarian GAGAL (kode/kontak tidak cocok).
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_PER_IP = 10;
const MAX_FAILED_PER_CODE = 5; // melindungi satu kode dari tebakan kontak dari banyak IP

const NOT_FOUND = "Pesanan tidak ditemukan. Periksa kembali kode order dan nomor WhatsApp / email yang dipakai saat memesan.";

export async function checkOrderAction(_prev: OrderCheckState, formData: FormData): Promise<OrderCheckState> {
  const rawCode = String(formData.get("orderCode") ?? "").slice(0, 40);
  const parsed = orderCheckSchema.safeParse({
    orderCode: rawCode,
    contact: String(formData.get("contact") ?? ""),
  });
  if (!parsed.success) {
    const fieldErrors: OrderCheckState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === "orderCode" || field === "contact") && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { fieldErrors, orderCode: rawCode };
  }

  const ipKey = `order-check:ip:${await getClientIp()}`;
  const codeKey = `order-check:code:${parsed.data.orderCode}`;
  const limits = [checkRateLimit(ipKey, MAX_FAILED_PER_IP), checkRateLimit(codeKey, MAX_FAILED_PER_CODE)];
  const blocked = limits.find((limit) => !limit.allowed);
  if (blocked) {
    return {
      error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(blocked.retryAfterSec / 60)} menit.`,
      orderCode: parsed.data.orderCode,
    };
  }

  const result = await checkOrder({ orderCode: parsed.data.orderCode, contact: parsed.data.contact.value });
  if (!result) {
    hitRateLimit(ipKey, WINDOW_MS);
    hitRateLimit(codeKey, WINDOW_MS);
    return { error: NOT_FOUND, orderCode: parsed.data.orderCode };
  }
  return { result, orderCode: result.orderCode };
}
