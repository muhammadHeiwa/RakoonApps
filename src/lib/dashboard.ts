/**
 * Helper murni dashboard owner (periode & pengisian deret waktu).
 * Keputusan pemilik: penjualan = tb_payment.amount (tanpa tip), tip = tb_payment.tip_amount,
 * total diterima = penjualan + tip; semuanya per tanggal bayar (order batal tidak dihitung),
 * grafik 30 hari & 12 bulan terakhir, terlaris = baris yang dibeli langsung (isi paket tidak
 * dihitung) dari order 30 hari terakhir.
 */
import { addDaysToDateString } from "./format";

export const DAILY_DAYS = 30;
export const MONTHLY_MONTHS = 12;

/** `n` tanggal terakhir s/d `today` (inklusif), urut naik. */
export function lastNDates(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDaysToDateString(today, i - (n - 1)));
}

/** `n` bulan terakhir (`yyyy-MM`) s/d bulan `today`, urut naik. */
export function lastNMonths(today: string, n: number): string[] {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 1 - (n - 1 - i), 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export type SeriesPoint = { key: string; revenue: number; tip: number; orders: number; current: boolean };

/**
 * Isi deret waktu: setiap kunci (tanggal/bulan) mendapat nilai, 0 bila tidak ada data.
 * `revenue` (penjualan tanpa tip) dan `tip` dalam rupiah (number; jumlah toko kecil masih jauh di bawah batas presisi).
 */
export function fillSeries(
  keys: string[],
  rows: { key: string; revenue: string | number | null; tip: string | number | null; orders: number }[],
): SeriesPoint[] {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return keys.map((key, index) => {
    const row = byKey.get(key);
    return {
      key,
      revenue: row?.revenue ? Number(row.revenue) : 0,
      tip: row?.tip ? Number(row.tip) : 0,
      orders: row?.orders ?? 0,
      current: index === keys.length - 1,
    };
  });
}
