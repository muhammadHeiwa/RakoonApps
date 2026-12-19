/**
 * Semua format tanggal, waktu, dan uang lewat file ini (lihat CLAUDE.md > Format).
 * Zona waktu selalu Asia/Jakarta, baik di server maupun browser.
 */
import { tz, TZDate } from "@date-fns/tz";
import { format } from "date-fns";

export const APP_TIMEZONE = "Asia/Jakarta";
const inJakarta = tz(APP_TIMEZONE);

type DateInput = Date | string | number;

const DB_DATETIME = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Mengubah input menjadi Date. String dari DB (`yyyy-MM-dd` / `yyyy-MM-dd HH:mm:ss`)
 * tidak membawa zona waktu dan dianggap jam dinding Asia/Jakarta.
 */
export function toDate(value: DateInput): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  const match = DB_DATETIME.exec(value.trim());
  if (match) {
    const [, y, mo, d, h = "0", mi = "0", s = "0"] = match;
    return new TZDate(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), APP_TIMEZONE);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Tanggal tidak valid: ${value}`);
  return parsed;
}

/** Data/teknis: `2026-12-13 10:22:39` */
export function formatDateTimeData(value: DateInput): string {
  return format(toDate(value), "yyyy-MM-dd HH:mm:ss", { in: inJakarta });
}

/** Data/teknis tanggal saja: `2026-12-13` */
export function formatDateData(value: DateInput): string {
  return format(toDate(value), "yyyy-MM-dd", { in: inJakarta });
}

/** Label UI: `13 December 2026, 10:22:39` */
export function formatDateTimeLabel(value: DateInput): string {
  return format(toDate(value), "d MMMM yyyy, HH:mm:ss", { in: inJakarta });
}

/** Label UI tanggal saja: `13 December 2026` */
export function formatDateLabel(value: DateInput): string {
  return format(toDate(value), "d MMMM yyyy", { in: inJakarta });
}

/** Tanggal hari ini di Jakarta, `yyyy-MM-dd`. */
export function todayJakarta(): string {
  return formatDateData(new Date());
}

/** Tambah/kurang hari pada tanggal `yyyy-MM-dd` (tanpa terpengaruh zona waktu). */
export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Rupiah: `Rp10.000`. Menerima number atau string DECIMAL dari DB ("10000.00").
 * Desimal hanya ditampilkan bila bukan nol (`Rp10.000,50`).
 */
export function formatRupiah(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "-";
  const str = typeof value === "number" ? value.toFixed(2) : value.trim();
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(str);
  if (!match) throw new Error(`Nominal tidak valid: ${value}`);
  const [, sign = "", intPart = "0", fracPart = ""] = match;
  const grouped = intPart.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const frac = fracPart.replace(/0+$/, "");
  return `${sign}Rp${grouped}${frac ? `,${frac.padEnd(2, "0").slice(0, 2)}` : ""}`;
}

/**
 * Rapikan nominal yang sedang diketik: "25000" → "Rp25.000", tanpa angka → "".
 * Sen di akhir teks tempelan ("Rp25.000,00") dibuang; maksimal 10 digit.
 */
export function formatRupiahInput(text: string): string {
  const digits = text.replace(/,\d*$/, "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 10);
  return digits ? formatRupiah(digits) : "";
}

/** Label bulan dari `yyyy-MM`: `December 2026`. */
export function formatMonthLabel(month: string): string {
  return format(toDate(`${month}-01`), "MMMM yyyy", { in: inJakarta });
}

/**
 * Rentang satu minggu (slot progres mingguan): `18–24 Dec`, lintas bulan `29 Dec – 4 Jan`,
 * lintas tahun `29 Dec 2026 – 4 Jan 2027`.
 */
export function formatWeekRange(startDate: string, endDate: string): string {
  const day = (date: string, pattern: string) => format(toDate(date), pattern, { in: inJakarta });
  if (startDate.slice(0, 4) !== endDate.slice(0, 4)) return `${day(startDate, "d MMM yyyy")} – ${day(endDate, "d MMM yyyy")}`;
  if (startDate.slice(0, 7) !== endDate.slice(0, 7)) return `${day(startDate, "d MMM")} – ${day(endDate, "d MMM")}`;
  return `${day(startDate, "d")}–${day(endDate, "d MMM")}`;
}

/** Label sumbu grafik (ringkas): tanggal `15 Dec`, bulan `Dec 26`. */
export function formatAxisDay(date: string): string {
  return format(toDate(date), "d MMM", { in: inJakarta });
}
export function formatAxisMonth(month: string): string {
  return format(toDate(`${month}-01`), "MMM yy", { in: inJakarta });
}

const compactRupiah = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

/** Rupiah ringkas untuk sumbu grafik: `Rp150 rb`, `Rp1,2 jt`. Nilai lengkap tetap di tooltip/tabel. */
export function formatRupiahCompact(value: number): string {
  return `Rp${compactRupiah.format(value)}`;
}

/** Rata-rata rating, 1 desimal: 4.666 → "4,7". */
export function formatRating(value: number): string {
  return value.toFixed(1).replace(".", ",");
}

const percentFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Persen gaya Indonesia, maks 2 desimal: 2.5 → "2,5%", 33.333 → "33,33%". */
export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}%`;
}
