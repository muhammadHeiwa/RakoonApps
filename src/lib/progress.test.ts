import { describe, expect, it } from "vitest";
import {
  buildCalendarMonths,
  daysBetweenInclusive,
  isLoggableDate,
  itemPeriod,
  lastLoggableDate,
  nextDetailStatus,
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
