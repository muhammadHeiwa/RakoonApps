/**
 * Logika murni log progres item `duration` (aman dipakai di client dan server).
 *
 * Keputusan pemilik:
 * - Tanggal yang boleh dicatat: start_date s/d hari ini (Asia/Jakarta), tidak melewati end_date.
 * - Hari `missed` hanya dicatat; end_date tidak bergeser.
 * - Status item ikut otomatis: ada log -> Dikerjakan; semua hari di rentang sudah dicatat -> Selesai.
 */
import { addDaysToDateString } from "./format";
import type { DetailStatus } from "./status";

export type ProgressStatus = "done" | "missed";

export const PROGRESS_STATUS_META: Record<ProgressStatus, { label: string; variant: "success" | "warning" }> = {
  done: { label: "Selesai", variant: "success" },
  missed: { label: "Terlewat", variant: "warning" },
};

/** Jumlah hari dari `from` s/d `to` (inklusif). Negatif/0 bila `to` sebelum `from`. */
export function daysBetweenInclusive(from: string, to: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split("-").map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000) + 1;
}

/**
 * Periode item: end_date dari DB, atau start_date + qty - 1 bila end_date kosong
 * (mis. data lama/contoh). Null bila tanggal mulai belum diisi.
 */
export function itemPeriod(startDate: string | null, endDate: string | null, qty: number) {
  if (!startDate) return null;
  return { startDate, endDate: endDate ?? addDaysToDateString(startDate, qty - 1) };
}

/** Tanggal terakhir yang boleh dicatat hari ini: min(end_date, today). Null bila belum mulai. */
export function lastLoggableDate(startDate: string, endDate: string, today: string): string | null {
  const last = endDate < today ? endDate : today;
  return last < startDate ? null : last;
}

/** Apakah `date` boleh dicatat (dalam rentang start..end dan bukan tanggal yang akan datang). */
export function isLoggableDate(date: string, startDate: string, endDate: string, today: string): boolean {
  return date >= startDate && date <= endDate && date <= today;
}

/**
 * Status item setelah log berubah. Item dibatalkan tidak disentuh.
 * Tanpa log status dibiarkan apa adanya (bisa saja sudah diubah manual oleh admin).
 */
export function nextDetailStatus(current: DetailStatus, loggedDays: number, totalDays: number): DetailStatus {
  if (current === "cancelled") return current;
  if (totalDays > 0 && loggedDays >= totalDays) return "completed";
  if (loggedDays > 0) return "in_progress";
  return current === "completed" ? "in_progress" : current;
}

export type CalendarDay = { date: string; day: number; inMonth: boolean };
export type CalendarMonth = { key: string; year: number; month: number; weeks: CalendarDay[][] };

/**
 * Grid kalender (minggu mulai Senin) untuk setiap bulan yang disentuh rentang start..end.
 * `month` 1-12. Hari di luar bulan ditandai `inMonth: false`.
 */
export function buildCalendarMonths(startDate: string, endDate: string): CalendarMonth[] {
  const months: CalendarMonth[] = [];
  let [year, month] = startDate.split("-").map(Number) as [number, number];
  const [endYear, endMonth] = endDate.split("-").map(Number) as [number, number];

  while (year < endYear || (year === endYear && month <= endMonth)) {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const weekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells = Math.ceil((weekday + daysInMonth) / 7) * 7;

    const weeks: CalendarDay[][] = [];
    for (let i = 0; i < cells; i++) {
      const date = addDaysToDateString(first, i - weekday);
      const day = Number(date.slice(8, 10));
      const cell = { date, day, inMonth: date.slice(0, 7) === first.slice(0, 7) };
      if (i % 7 === 0) weeks.push([]);
      weeks[weeks.length - 1]!.push(cell);
    }
    months.push({ key: first.slice(0, 7), year, month, weeks });

    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}
