/** Pengaturan self order & pembayaran QR DANA (aman dipakai di client). */

/** QR statis DANA Merchant milik toko. Ganti gambarnya di public/payment/, lalu deploy ulang. */
export const PAYMENT_QR_SRC = "/payment/dana-qris.png";

/**
 * Self order yang belum dibayar dibatalkan cron setelah sekian jam.
 * Samakan dengan UNPAID_HOURS di scripts/cancel-unpaid-orders.ts.
 */
export const SELF_ORDER_PAY_HOURS = 24;

/** Batas self order yang belum dibayar per UID (mencegah spam). */
export const MAX_OPEN_SELF_ORDERS = 3;

/** Status pembayaran untuk pelanggan selama order masih menunggu bayar. */
export type PublicPaymentState =
  | { status: "unpaid" }
  | { status: "review" }
  | { status: "rejected"; reason: string | null };
