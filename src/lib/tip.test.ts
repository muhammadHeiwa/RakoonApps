import { describe, expect, it } from "vitest";
import { isValidCustomerTip, transferTotal } from "./tip";
import { adminTipSchema, customerTipSchema } from "./validation/order";

describe("tip pelanggan", () => {
  it.each([
    ["0", 0],
    ["5000", 5000],
    ["10000", 10000],
    ["Rp20.000", 20000],
    ["1000", 1000],
    ["37000", 37000],
    ["Rp1.000.000", 1000000],
  ])("%s diterima", (text, value) => expect(customerTipSchema.parse(text)).toBe(value));

  it.each(["", "999", "1500", "500", "1001000", "-1000", "1000,50", "abc", "9999999999"])("%s ditolak", (text) =>
    expect(customerTipSchema.safeParse(text).error?.issues[0]?.message).toContain("kelipatan Rp1.000"),
  );

  it("NaN dan pecahan tidak valid", () => {
    expect(isValidCustomerTip(Number.NaN)).toBe(false);
    expect(isValidCustomerTip(1000.5)).toBe(false);
  });
});

describe("tip dari admin", () => {
  it.each([
    ["", 0],
    ["0", 0],
    ["Rp3.500", 3500],
    ["2000000", 2000000],
  ])("%s diterima", (text, value) => expect(adminTipSchema.parse(text)).toBe(value));

  it.each(["-1", "1,5", "abc"])("%s ditolak", (text) => expect(adminTipSchema.safeParse(text).success).toBe(false));
});

it("total transfer = total pesanan + tip", () => {
  expect(transferTotal("25000.00", 5000)).toBe(30000);
  expect(transferTotal("25000.00", "0.00")).toBe(25000);
});
