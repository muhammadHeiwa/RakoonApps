/** Label dan warna badge status (lihat .claude/rules/design.md > Status). */
import type { DETAIL_STATUSES, ORDER_STATUSES, PAYMENT_METHODS } from "./constants";

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type DetailStatus = (typeof DETAIL_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
type BadgeVariant = "success" | "info" | "warning" | "danger" | "neutral";

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; variant: BadgeVariant }> = {
  pending_payment: { label: "Menunggu bayar", variant: "warning" },
  paid: { label: "Lunas", variant: "success" },
  in_progress: { label: "Dikerjakan", variant: "info" },
  completed: { label: "Selesai", variant: "success" },
  cancelled: { label: "Dibatalkan", variant: "danger" },
};

export const DETAIL_STATUS_META: Record<DetailStatus, { label: string; variant: BadgeVariant }> = {
  queued: { label: "Antre", variant: "neutral" },
  in_progress: { label: "Dikerjakan", variant: "info" },
  completed: { label: "Selesai", variant: "success" },
  cancelled: { label: "Dibatalkan", variant: "danger" },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  qris: "QRIS",
  bank_transfer: "Transfer bank",
};

/**
 * Perubahan status manual oleh admin (keputusan pemilik):
 * maju berurutan paid -> in_progress -> completed; batal dari pending_payment/paid/in_progress.
 * pending_payment -> paid HANYA lewat trigger DB saat bukti bayar diupload.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["cancelled"],
  paid: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/** Order final tidak bisa diubah lagi. */
export const isFinalStatus = (status: OrderStatus) => status === "completed" || status === "cancelled";

export const GAME_SERVERS = ["Asia", "America", "Europe", "TW/HK/MO"] as const;
