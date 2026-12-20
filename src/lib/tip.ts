/** Aturan tip pelanggan (aman dipakai di client dan server). Semua nominal dalam rupiah bulat. */
import { formatRupiah } from "./format";

export const TIP_PRESETS = [0, 5_000, 10_000, 20_000] as const;
export const TIP_STEP = 1_000;
export const TIP_MAX = 1_000_000;

export const TIP_RULE = `Tip kelipatan ${formatRupiah(TIP_STEP)}, dari ${formatRupiah(TIP_STEP)} sampai ${formatRupiah(TIP_MAX)}.`;

/** Tip dari pelanggan: 0 (tanpa tip) atau kelipatan Rp1.000 sampai batas maksimal. */
export function isValidCustomerTip(tip: number): boolean {
  return Number.isInteger(tip) && tip >= 0 && tip <= TIP_MAX && tip % TIP_STEP === 0;
}

/** Total yang harus ditransfer = total pesanan + tip. QR statis hanya menerima rupiah bulat. */
export function transferTotal(totalPrice: string, tip: number | string): number {
  return Math.round(Number(totalPrice)) + Number(tip);
}
