import { describe, expect, it } from "vitest";
import { formatWeekRange } from "./format";
import {
  currentWeekStart,
  buildCalendarMonths,
  daysBetweenInclusive,
  isLoggableDate,
  itemPeriod,
  lastLoggableDate,
  isLoggableWeek,
  nextDetailStatus,
  nextWeeklyDetailStatus,
  progressSummary,
  trackedEndDate,
  weeklySlots,
  weekSlotIndex,
} from "./progress";

describe("rentang tanggal", () => {
  it("menghitung hari inklusif lintas bulan/tahun", () => {
    expect(daysBetweenInclusive("2026-12-05", "2026-12-05")).toBe(1);
    expect(daysBetweenInclusive("2026-12-05", "2027-01-03")).toBe(30);
    expect(daysBetweenInclusive("2026-12-05", "2026-12-04")).toBe(0);
  });

  it("hanya start..min(end, hari ini) yang boleh dicatat", () => {
    expect(isLoggableDate("2026-12-10", "2026-12-05", "2027-01-03", "2026-12-15")).toBe(true);
    expect(isLoggableDate("2026-12-04", "2026-12-05", "2027-01-03", "2026-12-15")).toBe(false);
    expect(isLoggableDate("2026-12-16", "2026-12-05", "2027-01-03", "2026-12-15")).toBe(false);
    expect(isLoggableDate("2027-01-04", "2026-12-05", "2027-01-03", "2027-02-01")).toBe(false);
    expect(lastLoggableDate("2026-12-05", "2027-01-03", "2026-12-15")).toBe("2026-12-15");
    expect(lastLoggableDate("2026-12-05", "2026-12-11", "2026-12-15")).toBe("2026-12-11");
    expect(lastLoggableDate("2026-12-20", "2026-12-26", "2026-12-15")).toBeNull();
  });
});

describe("nextDetailStatus", () => {
  it("log pertama -> dikerjakan, semua hari tercatat -> selesai", () => {
    expect(nextDetailStatus("queued", 0, 7)).toBe("queued");
    expect(nextDetailStatus("queued", 1, 7)).toBe("in_progress");
    expect(nextDetailStatus("in_progress", 7, 7)).toBe("completed");
  });

  it("selesai kembali dikerjakan bila log dihapus; batal tidak disentuh", () => {
    expect(nextDetailStatus("completed", 6, 7)).toBe("in_progress");
    expect(nextDetailStatus("completed", 0, 7)).toBe("in_progress");
    expect(nextDetailStatus("cancelled", 7, 7)).toBe("cancelled");
  });
});

describe("buildCalendarMonths", () => {
  it("membuat grid per bulan, minggu mulai Senin", () => {
    const months = buildCalendarMonths("2026-12-05", "2027-01-03");
    expect(months.map((m) => m.key)).toEqual(["2026-12", "2027-01"]);
    const dec = months[0]!;
    // 1 Desember 2026 = Selasa -> sel pertama Senin 30 November
    expect(dec.weeks[0]![0]).toEqual({ date: "2026-11-30", day: 30, inMonth: false });
    expect(dec.weeks[0]![1]).toEqual({ date: "2026-12-01", day: 1, inMonth: true });
    expect(dec.weeks.every((w) => w.length === 7)).toBe(true);
    expect(dec.weeks.flat().filter((d) => d.inMonth)).toHaveLength(31);
  });
});

describe("itemPeriod", () => {
  it("mengisi end_date kosong dari qty", () => {
    expect(itemPeriod("2026-12-05", null, 30)).toEqual({ startDate: "2026-12-05", endDate: "2027-01-03" });
    expect(itemPeriod("2026-12-05", "2026-12-06", 30)?.endDate).toBe("2026-12-06");
    expect(itemPeriod(null, null, 30)).toBeNull();
  });
});

describe("progres mingguan", () => {
  it("qty 4 -> 4 slot 7 hari berurutan, lintas bulan dan tahun", () => {
    expect(weeklySlots("2026-12-18", 4)).toEqual([
      { index: 1, startDate: "2026-12-18", endDate: "2026-12-24" },
      { index: 2, startDate: "2026-12-25", endDate: "2026-12-31" },
      { index: 3, startDate: "2027-01-01", endDate: "2027-01-07" },
      { index: 4, startDate: "2027-01-08", endDate: "2027-01-14" },
    ]);
    expect(weeklySlots("2026-12-18", 0)).toEqual([]);
  });

  it("tanggal akhir per jenis pelacakan", () => {
    expect(trackedEndDate("weekly", "2026-12-18", 4)).toBe("2027-01-14");
    expect(trackedEndDate("daily", "2026-12-18", 7)).toBe("2026-12-24");
    expect(trackedEndDate("none", "2026-12-18", 4)).toBeNull();
    expect(trackedEndDate("weekly", null, 4)).toBeNull();
  });

  it("hanya tanggal awal slot yang valid, s/d hari ini", () => {
    expect(weekSlotIndex("2026-12-18", 4, "2026-12-18")).toBe(1);
    expect(weekSlotIndex("2026-12-18", 4, "2027-01-08")).toBe(4);
    expect(weekSlotIndex("2026-12-18", 4, "2026-12-19")).toBeNull(); // bukan awal slot
    expect(weekSlotIndex("2026-12-18", 4, "2027-01-15")).toBeNull(); // slot ke-5
    expect(weekSlotIndex("2026-12-18", 4, "2026-12-11")).toBeNull(); // sebelum mulai
    expect(isLoggableWeek("2026-12-25", "2026-12-18", 4, "2026-12-24")).toBe(false); // minggu belum mulai
    expect(isLoggableWeek("2026-12-25", "2026-12-18", 4, "2026-12-25")).toBe(true);
  });

  it("status otomatis: selesai bila slot done = qty, terlewat tidak menyelesaikan", () => {
    expect(nextWeeklyDetailStatus("queued", 0, 0, 4)).toBe("queued");
    expect(nextWeeklyDetailStatus("queued", 1, 1, 4)).toBe("in_progress");
    expect(nextWeeklyDetailStatus("in_progress", 3, 4, 4)).toBe("in_progress"); // 1 minggu terlewat
    expect(nextWeeklyDetailStatus("in_progress", 4, 4, 4)).toBe("completed");
    expect(nextWeeklyDetailStatus("completed", 3, 3, 4)).toBe("in_progress"); // log dihapus
    expect(nextWeeklyDetailStatus("completed", 0, 0, 4)).toBe("in_progress");
    expect(nextWeeklyDetailStatus("cancelled", 4, 4, 4)).toBe("cancelled");
  });

  it("label rentang minggu", () => {
    expect(formatWeekRange("2026-12-18", "2026-12-24")).toBe("18–24 Dec");
    expect(formatWeekRange("2026-11-27", "2026-12-03")).toBe("27 Nov – 3 Dec");
    expect(formatWeekRange("2026-12-29", "2027-01-04")).toBe("29 Dec 2026 – 4 Jan 2027");
  });
});

describe("currentWeekStart", () => {
  it("mengembalikan awal minggu yang memuat hari ini", () => {
    expect(currentWeekStart("2026-12-18", 3, "2026-12-17")).toBeNull();
    expect(currentWeekStart("2026-12-18", 3, "2026-12-18")).toBe("2026-12-18");
    expect(currentWeekStart("2026-12-18", 3, "2026-12-31")).toBe("2026-12-25");
    expect(currentWeekStart("2026-12-18", 3, "2027-01-07")).toBe("2027-01-01");
    expect(currentWeekStart("2026-12-18", 3, "2027-01-08")).toBeNull();
  });
});

describe("progressSummary", () => {
  const log = (logDate: string, progressStatus: "done" | "missed") => ({ logDate, progressStatus });

  it("harian: total hari, terlewat, dan belum dicatat s/d hari ini", () => {
    const item = { progressTracking: "daily" as const, qty: 7, startDate: "2026-12-01", endDate: null };
    const logs = [log("2026-12-01", "done"), log("2026-12-02", "missed")];
    expect(progressSummary({ ...item, logs }, "2026-12-04")).toMatchObject({
      period: { startDate: "2026-12-01", endDate: "2026-12-07" },
      done: 1,
      missed: 1,
      total: 7,
      unloggedSoFar: 2,
    });
  });

  it("mingguan: hanya minggu yang sudah dimulai yang dihitung belum dicatat", () => {
    const item = { progressTracking: "weekly" as const, qty: 4, startDate: "2026-12-01", endDate: null };
    expect(progressSummary({ ...item, logs: [log("2026-12-01", "done")] }, "2026-12-10")).toMatchObject({
      period: { startDate: "2026-12-01", endDate: "2026-12-28" },
      done: 1,
      missed: 0,
      total: 4,
      unloggedSoFar: 1,
    });
  });

  it("tanggal mulai kosong: tanpa periode", () => {
    const item = { progressTracking: "daily" as const, qty: 7, startDate: null, endDate: null, logs: [] };
    expect(progressSummary(item, "2026-12-04")).toMatchObject({ period: null, done: 0, total: 7, unloggedSoFar: 0 });
  });
});
