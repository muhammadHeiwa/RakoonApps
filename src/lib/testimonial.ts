/** Aturan testimoni pelanggan (aman dipakai di client dan server). */
import type { TestimonialStage } from "./constants";
import type { OrderStatus } from "./status";

export const TESTIMONIAL_COMMENT_MAX = 500;
export const TESTIMONIAL_NAME_MAX = 50;
export const ANONYMOUS_NAME = "Anonim";
export const RATINGS = [1, 2, 3, 4, 5] as const;

export const TESTIMONIAL_STAGE_LABELS: Record<TestimonialStage, string> = {
  paid: "Pelayanan",
  completed: "Hasil joki",
};

/**
 * Stage testimoni untuk status order saat ini. Setelah lunas sampai sebelum selesai = `paid`;
 * order selesai = `completed`. Order yang belum dibayar atau dibatalkan tidak diminta testimoni.
 */
export function testimonialStageFor(status: OrderStatus): TestimonialStage | null {
  switch (status) {
    case "paid":
    case "in_progress":
      return "paid";
    case "completed":
      return "completed";
    default:
      return null;
  }
}

// ------------------------------------------------------------------ "Nanti saja" (localStorage)
const DISMISS_MS = 24 * 60 * 60 * 1000;
const dismissKey = (orderCode: string, stage: TestimonialStage) => `testimonial_dismiss_${orderCode}_${stage}`;

/** true bila pelanggan menekan "Nanti saja" untuk stage ini dalam 24 jam terakhir. */
export function isTestimonialDismissed(orderCode: string, stage: TestimonialStage): boolean {
  try {
    const at = Number(localStorage.getItem(dismissKey(orderCode, stage)));
    return at > 0 && Date.now() - at < DISMISS_MS;
  } catch {
    return false; // localStorage diblokir browser
  }
}

export function dismissTestimonial(orderCode: string, stage: TestimonialStage): void {
  try {
    localStorage.setItem(dismissKey(orderCode, stage), String(Date.now()));
  } catch {
    // localStorage diblokir: modal muncul lagi pada pencarian berikutnya
  }
}
