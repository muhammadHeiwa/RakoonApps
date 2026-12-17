import { describe, expect, it } from "vitest";
import { isValidTiktok, normalizeTiktok } from "./tiktok";
import { customerSchema } from "./validation/order";

describe("normalizeTiktok", () => {
  it("menghapus spasi dan awalan @, lalu huruf kecil", () => {
    expect(normalizeTiktok("@Budi.HSR")).toBe("budi.hsr");
    expect(normalizeTiktok("  @@sinta_ hsr ")).toBe("sinta_hsr");
    expect(normalizeTiktok("RakoonApps")).toBe("rakoonapps");
  });

  it("hanya huruf, angka, titik, dan garis bawah yang valid", () => {
    expect(isValidTiktok("budi.hsr_01")).toBe(true);
    expect(isValidTiktok("budi-hsr")).toBe(false);
    expect(isValidTiktok("")).toBe(false);
    expect(isValidTiktok("a".repeat(51))).toBe(false);
  });
});

describe("customerSchema.tiktokUsername", () => {
  const parse = (tiktokUsername: string) =>
    customerSchema.safeParse({ whatsappNumber: "081234567890", customerName: "Budi", tiktokUsername });

  it("kosong menjadi null (opsional)", () => {
    expect(parse("   ").data?.tiktokUsername).toBeNull();
    expect(parse("@").data?.tiktokUsername).toBeNull();
  });

  it("dinormalisasi sebelum disimpan", () => {
    expect(parse(" @Budi.HSR ").data?.tiktokUsername).toBe("budi.hsr");
  });

  it("menolak karakter yang tidak dipakai TikTok", () => {
    expect(parse("budi#hsr").success).toBe(false);
  });
});
