import { describe, expect, it } from "vitest";
import { datesBetween, defaultReportFilter, monthsBetween, reportFileName } from "./report";
import { reportFilterSchema } from "./validation/report";

describe("defaultReportFilter", () => {
  it("bulan berjalan dan semua status kecuali dibatalkan", () => {
    expect(defaultReportFilter("2026-12-17")).toEqual({
      from: "2026-12-01",
      to: "2026-12-17",
      statuses: ["pending_payment", "paid", "in_progress", "completed"],
    });
  });
});

describe("deret tanggal dan bulan", () => {
  it("datesBetween inklusif, lintas bulan", () => {
    expect(datesBetween("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(datesBetween("2026-12-05", "2026-12-05")).toEqual(["2026-12-05"]);
  });

  it("monthsBetween lintas tahun", () => {
    expect(monthsBetween("2026-11-15", "2027-02-01")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("nama file", () => {
    expect(reportFileName("2026-12-01", "2026-12-31")).toBe("laporan-rakoonapps-2026-12-01-2026-12-31.xlsx");
  });
});

describe("reportFilterSchema", () => {
  const parse = (from: string, to: string, statuses: string[] = ["paid"]) =>
    reportFilterSchema.safeParse({ from, to, statuses });

  it("status diurutkan dan diduplikasi sesuai urutan ENUM", () => {
    expect(parse("2026-12-01", "2026-12-31", ["completed", "paid", "paid"]).data?.statuses).toEqual(["paid", "completed"]);
  });

  it("menolak rentang terbalik, terlalu panjang, tanpa status, atau status asing", () => {
    expect(parse("2026-12-31", "2026-12-01").success).toBe(false);
    expect(parse("2026-01-01", "2027-01-02").success).toBe(false); // 367 hari
    expect(parse("2026-01-01", "2027-01-01").success).toBe(true); // 366 hari
    expect(parse("2026-12-01", "2026-12-31", []).success).toBe(false);
    expect(parse("2026-12-01", "2026-12-31", ["hacked"]).success).toBe(false);
    expect(parse("2026-13-01", "2026-12-31").success).toBe(false);
    expect(parse("2026-02-30", "2026-03-31").success).toBe(false);
  });
});
