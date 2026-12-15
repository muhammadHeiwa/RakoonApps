import { describe, expect, it } from "vitest";
import {
  addLine,
  buildSummaryText,
  clampQty,
  removeLine,
  setLineQty,
  simulate,
  toCents,
  upsertLine,
  type SimProduct,
} from "./simulator";

const area: SimProduct = {
  productId: 1,
  productName: "Planet A - Area 1",
  serviceType: "one_time",
  unit: "item",
  price: "10000.00",
  isManualPrice: false,
  minQty: 1,
};
const daily: SimProduct = { ...area, productId: 12, productName: "Daily", serviceType: "duration", unit: "day", price: "3000.00", minQty: 7 };
const build: SimProduct = { ...area, productId: 14, productName: "Joki Build Karakter", price: null, isManualPrice: true };
const pkg: SimProduct = { ...area, productId: 15, productName: "Paket Full Patch 4.8", serviceType: "package", price: "350000.00" };
const products = new Map([area, daily, build, pkg].map((p) => [p.productId, p]));

describe("toCents", () => {
  it("mengubah DECIMAL string ke sen", () => {
    expect(toCents("3000.00")).toBe(300000);
    expect(toCents("10.5")).toBe(1050);
    expect(toCents("7")).toBe(700);
    expect(() => toCents("1.234")).toThrow();
  });
});

describe("qty", () => {
  it("mengikuti min qty, paket selalu 1, maks 999", () => {
    expect(clampQty(daily, 3)).toBe(7);
    expect(clampQty(daily, 30.7)).toBe(30);
    expect(clampQty(pkg, 5)).toBe(1);
    expect(clampQty(area, 5000)).toBe(999);
    expect(clampQty(area, Number.NaN)).toBe(1);
  });

  it("tambah: item ditambah 1, per hari/paket tidak digandakan", () => {
    let lines = addLine([], area);
    lines = addLine(lines, area);
    lines = addLine(lines, daily);
    lines = addLine(lines, daily);
    lines = addLine(lines, pkg);
    lines = addLine(lines, pkg);
    expect(lines).toEqual([
      { productId: 1, qty: 2 },
      { productId: 12, qty: 7 },
      { productId: 15, qty: 1 },
    ]);
    expect(setLineQty(lines, daily, 2)[1]).toEqual({ productId: 12, qty: 7 });
    expect(upsertLine(lines, daily, 30)[1]).toEqual({ productId: 12, qty: 30 });
    expect(upsertLine([], daily, 3)).toEqual([{ productId: 12, qty: 7 }]);
    expect(upsertLine(lines, pkg, 4)[2]).toEqual({ productId: 15, qty: 1 });
    expect(removeLine(lines, 1)).toHaveLength(2);
  });
});

describe("simulate", () => {
  it("menjumlah total, harga manual tidak dihitung, produk hilang diabaikan", () => {
    const result = simulate(
      [
        { productId: 1, qty: 2 },
        { productId: 12, qty: 30 },
        { productId: 14, qty: 1 },
        { productId: 999, qty: 1 },
      ],
      products,
    );
    expect(result.rows).toHaveLength(3);
    expect(result.totalCents).toBe(11_000_000); // 20.000 + 90.000
    expect(result.manualCount).toBe(1);

    expect(buildSummaryText("Honkai: Star Rail", result)).toBe(
      [
        "Simulasi harga RakoonApps - Honkai: Star Rail",
        "- Planet A - Area 1 x 2 item = Rp20.000",
        "- Daily x 30 hari = Rp90.000",
        "- Joki Build Karakter x 1 item = harga menyesuaikan",
        "Perkiraan total: Rp110.000 (+1 item harga menyesuaikan)",
        "Ini simulasi, bukan tagihan. Harga final dikonfirmasi admin.",
      ].join("\n"),
    );
  });
});
