"use server";

import { after } from "next/server";
import type { ActionResult } from "@/lib/action-result";
import type { SelfOrderInput } from "@/lib/validation/order";
import { publicAction } from "@/server/action";
import { getClientIp } from "@/server/client-ip";
import { notifyNewSelfOrder } from "@/server/discord/order-notify";
import { checkRateLimit, hitRateLimit } from "@/server/rate-limit";
import { createSelfOrder } from "@/server/services/order";
import { OrderNotFoundError, submitPaymentProof } from "@/server/services/payment-submission";

const HOUR_MS = 60 * 60 * 1000;
const MAX_ORDERS_PER_IP = 5; // per jam
const MAX_UPLOADS_PER_IP = 15; // per jam
const MAX_FAILED_PER_CODE = 5; // tebakan UID untuk satu kode, per jam

const tooMany = (retryAfterSec: number) => ({
  ok: false as const,
  error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(retryAfterSec / 60)} menit.`,
});

/** Self order dari halaman pricelist. Harga dan aturan produk dihitung ulang di server. */
export async function createSelfOrderAction(
  input: SelfOrderInput,
): Promise<ActionResult<{ orderCode: string; totalPrice: string }>> {
  return publicAction(async () => {
    const key = `self-order:ip:${await getClientIp()}`;
    const limit = checkRateLimit(key, MAX_ORDERS_PER_IP);
    if (!limit.allowed) return tooMany(limit.retryAfterSec);
    const { orderId, orderCode, totalPrice } = await createSelfOrder(input);
    hitRateLimit(key, HOUR_MS);
    // Notifikasi channel admin Discord, dikirim setelah respons agar pelanggan tidak menunggu.
    after(() => notifyNewSelfOrder(orderId));
    return { ok: true, data: { orderCode, totalPrice } };
  });
}

/** Pelanggan mengirim bukti pembayaran QR; kode order dan UID game utama harus cocok. */
export async function submitPaymentProofAction(formData: FormData): Promise<ActionResult> {
  return publicAction(async () => {
    const text = (name: string) => String(formData.get(name) ?? "").slice(0, 100);
    const orderCode = text("orderCode");
    const ipKey = `payment-proof:ip:${await getClientIp()}`;
    const codeKey = `payment-proof:code:${orderCode.trim().toUpperCase()}`;
    const limits = [checkRateLimit(ipKey, MAX_UPLOADS_PER_IP), checkRateLimit(codeKey, MAX_FAILED_PER_CODE)];
    const blocked = limits.find((limit) => !limit.allowed);
    if (blocked) return tooMany(blocked.retryAfterSec);

    hitRateLimit(ipKey, HOUR_MS);
    try {
      await submitPaymentProof({ orderCode, gameUid: text("gameUid"), amount: text("amount"), tip: text("tip") }, formData.get("proof"));
    } catch (err) {
      if (err instanceof OrderNotFoundError) hitRateLimit(codeKey, HOUR_MS);
      throw err;
    }
    return { ok: true, message: "Bukti terkirim. Admin akan memeriksanya." };
  });
}
