import { describe, expect, it } from "vitest";
import { fillSeries, lastNDates, lastNMonths } from "./dashboard";

describe("periode", () => {
  it("30 hari terakhir lintas bulan", () => {
    const dates = lastNDates("2026-12-15", 30);
    expect(dates).toHaveLength(30);
    expect(dates[0]).toBe("2026-11-16");
    expect(dates.at(-1)).toBe("2026-12-15");
  });

  it("12 bulan terakhir lintas tahun", () => {
    const months = lastNMonths("2026-02-10", 12);
    expect(months[0]).toBe("2025-03");
    expect(months.at(-1)).toBe("2026-02");
  });
});

describe("fillSeries", () => {
  it("mengisi kekosongan dengan 0 dan menandai periode berjalan", () => {
    const series = fillSeries(["2026-10", "2026-11", "2026-12"], [{ key: "2026-12", revenue: "510000.00", tip: "15000.00", orders: 2 }]);
    expect(series).toEqual([
      { key: "2026-10", revenue: 0, tip: 0, orders: 0, current: false },
      { key: "2026-11", revenue: 0, tip: 0, orders: 0, current: false },
      { key: "2026-12", revenue: 510000, tip: 15000, orders: 2, current: true },
    ]);
  });
});
