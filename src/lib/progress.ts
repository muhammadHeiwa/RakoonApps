/**
 * Logika murni log progres (aman dipakai di client dan server). Item dilacak menurut
 * tb_product.progress_tracking: `daily` (satu log per hari) atau `weekly` (satu log per minggu).
 *
 * Keputusan pemilik untuk harian:
 * - Tanggal yang boleh dicatat: start_date s/d hari ini (Asia/Jakarta), tidak melewati end_date.
 * - Hari `missed` hanya dicatat; end_date tidak bergeser.
 * - Status item ikut otomatis: ada log -> Dikerjakan; semua hari di rentang sudah dicatat -> Selesai.
 */
import type { ProgressTracking } from "./constants";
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

// ------------------------------------------------------------------ jenis pelacakan

export const PROGRESS_TRACKING_LABELS: Record<ProgressTracking, string> = {
  none: "Tidak ada",
  daily: "Harian",
  weekly: "Mingguan",
};

export const DAYS_PER_WEEK = 7;

/** Item dengan pelacakan ini dicatat progresnya (punya tanggal mulai dan periode). */
export const isTracked = (tracking: ProgressTracking) => tracking !== "none";

/**
 * Tanggal akhir periode item: harian = mulai + qty − 1; mingguan = mulai + 7 × qty − 1.
 * Null bila tidak dilacak atau tanggal mulai kosong.
 */
export function trackedEndDate(tracking: ProgressTracking, startDate: string | null, qty: number): string | null {
  if (!startDate) return null;
  if (tracking === "daily") return addDaysToDateString(startDate, qty - 1);
  if (tracking === "weekly") return addDaysToDateString(startDate, DAYS_PER_WEEK * qty - 1);
  return null;
}

// ------------------------------------------------------------------ mingguan

export type WeekSlot = { index: number; startDate: string; endDate: string };

/** Slot minggu ke-1..qty: mulai + 7(n−1) s/d +6 hari. `log_date` sebuah slot = tanggal mulainya. */
export function weeklySlots(startDate: string, qty: number): WeekSlot[] {
  return Array.from({ length: Math.max(0, qty) }, (_, i) => {
    const slotStart = addDaysToDateString(startDate, DAYS_PER_WEEK * i);
    return { index: i + 1, startDate: slotStart, endDate: addDaysToDateString(slotStart, DAYS_PER_WEEK - 1) };
  });
}

/** Nomor slot (1-based) bila `logDate` adalah tanggal mulai salah satu slot; selain itu null. */
export function weekSlotIndex(startDate: string, qty: number, logDate: string): number | null {
  const offset = daysBetweenInclusive(startDate, logDate) - 1;
  if (offset < 0 || offset % DAYS_PER_WEEK !== 0) return null;
  const index = offset / DAYS_PER_WEEK + 1;
  return index <= qty ? index : null;
}

/** Tanggal awal slot yang memuat `today`; null bila periode belum mulai atau sudah lewat. */
export function currentWeekStart(startDate: string, qty: number, today: string): string | null {
  const offset = daysBetweenInclusive(startDate, today) - 1;
  if (offset < 0 || offset >= DAYS_PER_WEEK * qty) return null;
  return addDaysToDateString(startDate, offset - (offset % DAYS_PER_WEEK));
}

/** Slot boleh dicatat bila tanggalnya awal slot yang valid dan minggunya sudah dimulai (≤ hari ini). */
export function isLoggableWeek(logDate: string, startDate: string, qty: number, today: string): boolean {
  return weekSlotIndex(startDate, qty, logDate) !== null && logDate <= today;
}

/**
 * Status item mingguan setelah log berubah (keputusan pemilik): slot `done` = qty -> Selesai;
 * ada slot tercatat tapi belum lengkap -> Dikerjakan. Minggu terlewat tidak menyelesaikan item,
 * admin menutupnya manual. Item dibatalkan tidak disentuh.
 */
export function nextWeeklyDetailStatus(
  current: DetailStatus,
  doneSlots: number,
  loggedSlots: number,
  qty: number,
): DetailStatus {
  if (current === "cancelled") return current;
  if (qty > 0 && doneSlots >= qty) return "completed";
  if (loggedSlots > 0) return "in_progress";
  return current === "completed" ? "in_progress" : current;
}

/** Ringkasan progres satu item (admin dan Cek pesanan memakai hitungan yang sama). */
export function progressSummary(
  item: {
    progressTracking: ProgressTracking;
    qty: number;
    startDate: string | null;
    endDate: string | null;
    logs: { logDate: string; progressStatus: ProgressStatus }[];
  },
  today: string,
) {
  const weekly = item.progressTracking === "weekly";
  const period = weekly
    ? item.startDate
      ? { startDate: item.startDate, endDate: item.endDate ?? trackedEndDate("weekly", item.startDate, item.qty)! }
      : null
    : itemPeriod(item.startDate, item.endDate, item.qty);
  const slots = weekly && item.startDate ? weeklySlots(item.startDate, item.qty) : [];
  const done = item.logs.filter((log) => log.progressStatus === "done").length;

  let unloggedSoFar = 0;
  if (weekly) {
    const logged = new Set(item.logs.map((log) => log.logDate));
    unloggedSoFar = slots.filter((slot) => slot.startDate <= today && !logged.has(slot.startDate)).length;
  } else if (period) {
    const last = lastLoggableDate(period.startDate, period.endDate, today);
    unloggedSoFar = last
      ? daysBetweenInclusive(period.startDate, last) - item.logs.filter((log) => log.logDate <= last).length
      : 0;
  }
  return {
    period,
    slots,
    done,
    missed: item.logs.length - done,
    total: !weekly && period ? daysBetweenInclusive(period.startDate, period.endDate) : item.qty,
    /** Hari/minggu s/d hari ini yang belum dicatat. */
    unloggedSoFar,
  };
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
