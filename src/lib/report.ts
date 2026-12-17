/** Fungsi murni laporan Excel (tanpa akses DB, mudah dites). */
import { ORDER_STATUSES } from "./constants";
import { addDaysToDateString } from "./format";
import type { OrderStatus } from "./status";

/** Bawaan: bulan berjalan s/d hari ini, semua status kecuali dibatalkan. */
export function defaultReportFilter(today: string): { from: string; to: string; statuses: OrderStatus[] } {
  return {
    from: `${today.slice(0, 7)}-01`,
    to: today,
    statuses: ORDER_STATUSES.filter((status) => status !== "cancelled"),
  };
}

/** Semua tanggal `yyyy-MM-dd` dari `from` s/d `to` (inklusif). */
export function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let date = from; date <= to; date = addDaysToDateString(date, 1)) dates.push(date);
  return dates;
}

/** Semua bulan `yyyy-MM` yang disentuh rentang `from` s/d `to`. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, month] = from.split("-").map(Number) as [number, number];
  const last = to.slice(0, 7);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key > last) break;
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

export function reportFileName(from: string, to: string): string {
  return `laporan-rakoonapps-${from}-${to}.xlsx`;
}
