import { describe, expect, it } from "vitest";
import { remapPackageItems, renameForPatch } from "./rolling-patch-utils";

describe("renameForPatch", () => {
  it("mengganti token versi utuh", () => {
    expect(renameForPatch("MOC 4.8 Starward", "4.8", "4.9")).toBe("MOC 4.9 Starward");
    expect(renameForPatch("Paket Full Patch 4.8", "4.8", "5.0")).toBe("Paket Full Patch 5.0");
    expect(renameForPatch("Event Limited 4.8 - Semua", "4.8", "4.9")).toBe("Event Limited 4.9 - Semua");
  });

  it("tidak mengganti angka yang hanya mirip", () => {
    expect(renameForPatch("Area 14.8", "4.8", "4.9")).toBe("Area 14.8");
    expect(renameForPatch("Versi 4.80", "4.8", "4.9")).toBe("Versi 4.80");
    expect(renameForPatch("Versi 4.8.1", "4.8", "4.9")).toBe("Versi 4.8.1");
    expect(renameForPatch("Daily", "4.8", "4.9")).toBe("Daily");
  });
});

describe("remapPackageItems", () => {
  it("mengarahkan item yang disalin ke id baru, item lain tetap", () => {
    const idMap = new Map([
      [15, 115],
      [5, 105],
    ]);
    const result = remapPackageItems(
      [
        { packageId: 15, itemProductId: 13, qty: 42, sortOrder: 2 },
        { packageId: 15, itemProductId: 5, qty: 1, sortOrder: 1 },
        { packageId: 99, itemProductId: 5, qty: 1, sortOrder: 1 },
      ],
      idMap,
    );
    expect(result).toEqual([
      { packageId: 115, itemProductId: 13, qty: 42, sortOrder: 2 }, // urutan isi paket ikut disalin
      { packageId: 115, itemProductId: 105, qty: 1, sortOrder: 1 },
    ]);
  });
});
