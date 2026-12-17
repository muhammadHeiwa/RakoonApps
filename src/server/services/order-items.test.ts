import { describe, expect, it } from "vitest";
import { orderCodeDatePrefix, parseOrderSequence, randomOrderSuffix } from "./order-code";
import { ItemRuleError, planOrderItem, type OrderableProduct, type PackageContent } from "./order-items";

const daily: OrderableProduct = {
  productId: 12,
  productName: "Daily",
  serviceType: "duration",
  progressTracking: "daily",
  unit: "day",
  price: "3000.00",
  isManualPrice: 0,
  minQty: 7,
};
const build: OrderableProduct = {
  productId: 14,
  productName: "Joki Build Karakter",
  serviceType: "one_time",
  progressTracking: "none",
  unit: "item",
  price: null,
  isManualPrice: 1,
  minQty: 1,
};
const pkg: OrderableProduct = {
  productId: 15,
  productName: "Paket Full Patch 4.8",
  serviceType: "package",
  progressTracking: "none",
  unit: "item",
  price: "350000.00",
  isManualPrice: 0,
  minQty: 1,
};
const contents: PackageContent[] = [
  { packageId: 15, itemProductId: 13, productName: "Daily + Weekly Quest", serviceType: "duration", progressTracking: "daily", qty: 42 },
  { packageId: 15, itemProductId: 5, productName: "MOC 4.8 Starward", serviceType: "one_time", progressTracking: "none", qty: 1 },
  { packageId: 15, itemProductId: 16, productName: "Divergent Universe Mingguan", serviceType: "one_time", progressTracking: "weekly", qty: 4 },
];

describe("planOrderItem", () => {
  it("produk per hari: harga disalin, tanggal selesai = mulai + qty - 1", () => {
    const plan = planOrderItem({ productId: 12, qty: 30, unitPrice: "1", startDate: "2026-12-05" }, daily, []);
    expect(plan.line).toMatchObject({ productName: "Daily", unitPrice: "3000.00", qty: 30, endDate: "2027-01-03" });
    expect(plan.children).toHaveLength(0);
  });

  it("produk mingguan: tanggal selesai = mulai + 7 x qty - 1", () => {
    const weekly: OrderableProduct = { ...build, productId: 16, productName: "Divergent Universe Mingguan", progressTracking: "weekly", price: "15000.00", isManualPrice: 0 };
    const plan = planOrderItem({ productId: 16, qty: 4, unitPrice: null, startDate: "2026-12-18" }, weekly, []);
    expect(plan.line).toMatchObject({ qty: 4, startDate: "2026-12-18", endDate: "2027-01-14" });
  });

  it("menolak qty di bawah minimal", () => {
    expect(() => planOrderItem({ productId: 12, qty: 6, unitPrice: null, startDate: null }, daily, [])).toThrow(
      "minimal 7 hari",
    );
  });

  it("harga manual wajib diisi admin", () => {
    expect(() => planOrderItem({ productId: 14, qty: 1, unitPrice: null, startDate: null }, build, [])).toThrow(
      ItemRuleError,
    );
    expect(planOrderItem({ productId: 14, qty: 1, unitPrice: "80000", startDate: null }, build, []).line.unitPrice).toBe(
      "80000",
    );
  });

  it("paket dipecah: baris paket berharga + anak harga 0, qty paket harus 1", () => {
    const plan = planOrderItem({ productId: 15, qty: 1, unitPrice: null, startDate: "2026-12-11" }, pkg, contents);
    expect(plan.line).toMatchObject({ unitPrice: "350000.00", qty: 1 });
    expect(plan.children).toEqual([
      expect.objectContaining({ productId: 13, unitPrice: "0", qty: 42, startDate: "2026-12-11", endDate: "2027-01-21" }),
      expect.objectContaining({ productId: 5, unitPrice: "0", qty: 1, startDate: null, endDate: null }),
      // isi mingguan x4: 4 minggu sejak tanggal mulai paket
      expect.objectContaining({ productId: 16, unitPrice: "0", qty: 4, startDate: "2026-12-11", endDate: "2027-01-07" }),
    ]);
    expect(() => planOrderItem({ productId: 15, qty: 2, unitPrice: null, startDate: null }, pkg, contents)).toThrow(
      "harus 1",
    );
  });

  it("produk tidak tersedia", () => {
    expect(() => planOrderItem({ productId: 4, qty: 1, unitPrice: null, startDate: null }, undefined, [])).toThrow(
      "tidak tersedia",
    );
  });
});

describe("kode order", () => {
  it("prefix memakai tanggal Jakarta", () => {
    // 2026-12-13 18:00 UTC = 2026-12-14 01:00 WIB
    expect(orderCodeDatePrefix(new Date("2026-12-13T18:00:00Z"))).toBe("KRD20261214");
  });
  it("urutan dan sufiks acak", () => {
    expect(parseOrderSequence("KRD20261213001ANB9P")).toBe(1);
    expect(parseOrderSequence("KRD20261213042ANB9P")).toBe(42);
    expect(randomOrderSuffix()).toMatch(/^[A-Z0-9]{5}$/);
  });
});
