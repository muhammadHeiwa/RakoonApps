import { describe, expect, it } from "vitest";
import {
  addDaysToDateString,
  formatAxisDay,
  formatAxisMonth,
  formatDateLabel,
  formatDateTimeData,
  formatDateTimeLabel,
  formatMonthLabel,
  formatRupiah,
  formatRupiahCompact,
  formatRupiahInput,
} from "./format";

describe("format tanggal (Asia/Jakarta)", () => {
  it("string DB dianggap jam dinding Jakarta", () => {
    expect(formatDateTimeData("2026-12-13 10:22:39")).toBe("2026-12-13 10:22:39");
    expect(formatDateTimeLabel("2026-12-13 10:22:39")).toBe("13 December 2026, 10:22:39");
    expect(formatDateLabel("2026-12-03")).toBe("3 December 2026");
  });

  it("Date UTC dikonversi ke Jakarta (+7)", () => {
    expect(formatDateTimeData(new Date("2026-12-13T20:00:00Z"))).toBe("2026-12-14 03:00:00");
  });

  it("menambah hari pada tanggal", () => {
    expect(addDaysToDateString("2026-12-03", -1)).toBe("2026-12-02");
    expect(addDaysToDateString("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("formatRupiah", () => {
  it("memformat nominal", () => {
    expect(formatRupiah(10000)).toBe("Rp10.000");
    expect(formatRupiah("350000.00")).toBe("Rp350.000");
    expect(formatRupiah("3000")).toBe("Rp3.000");
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah("1234567.50")).toBe("Rp1.234.567,50");
    expect(formatRupiah(null)).toBe("-");
  });
});

describe("formatRupiahInput", () => {
  it.each([
    ["", ""],
    ["Rp", ""],
    ["0", ""],
    ["5", "Rp5"],
    ["25000", "Rp25.000"],
    ["Rp25.0000", "Rp250.000"],
    ["Rp25.00", "Rp2.500"],
    ["Rp 160.000,00", "Rp160.000"],
    ["12345678901", "Rp1.234.567.890"],
  ])("%s → %s", (input, expected) => expect(formatRupiahInput(input)).toBe(expected));
});

describe("label grafik", () => {
  it("format bulan dan sumbu", () => {
    expect(formatMonthLabel("2026-12")).toBe("December 2026");
    expect(formatAxisDay("2026-12-05")).toBe("5 Dec");
    expect(formatAxisMonth("2027-01")).toBe("Jan 27");
    expect(formatRupiahCompact(0)).toBe("Rp0");
    expect(formatRupiahCompact(150000)).toMatch(/^Rp150\s?rb$/);
  });
});
