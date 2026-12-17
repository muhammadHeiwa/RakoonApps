import { describe, expect, it } from "vitest";
import { contactSchema, normalizeContact, normalizeNumber } from "./contact";

const parse = (input: string) => contactSchema.safeParse(input);

describe("normalizeNumber", () => {
  it("membuang spasi, -, +, titik, kurung; awalan tidak diubah", () => {
    expect(normalizeNumber("0812 3456 7890")).toBe("081234567890");
    expect(normalizeNumber("+62 812-3456-7890")).toBe("6281234567890");
    expect(normalizeNumber("(0812) 3456.7890")).toBe("081234567890");
    expect(normalizeNumber("81234567890")).toBe("81234567890");
  });
});

describe("contactSchema", () => {
  it("nomor: type number, hanya pemisah yang dibuang", () => {
    expect(parse("+62 812-3456-7890").data).toEqual({ type: "number", value: "6281234567890" });
    expect(parse("0812 3456 7890").data).toEqual({ type: "number", value: "081234567890" });
  });

  it("nomor bukan HP juga diterima (bebas awalan), 5–20 digit", () => {
    expect(parse("12345").data).toEqual({ type: "number", value: "12345" }); // 5 digit
    expect(parse("800123456").data).toEqual({ type: "number", value: "800123456" });
    expect(parse("1".repeat(20)).success).toBe(true); // 20 digit
    expect(parse("1234").success).toBe(false); // 4 digit
    expect(parse("1".repeat(21)).success).toBe(false); // 21 digit
  });

  it("nomor: menolak huruf dan simbol lain", () => {
    expect(parse("0812abc7890").error?.issues[0]?.message).toContain("hanya boleh berisi angka");
    expect(parse("0812#7890").success).toBe(false);
  });

  it("email: type email, huruf kecil", () => {
    expect(parse("  Budi.HSR@Gmail.COM ").data).toEqual({ type: "email", value: "budi.hsr@gmail.com" });
  });

  it("email tidak valid ditolak", () => {
    expect(parse("budi@").success).toBe(false);
    expect(parse("budi @gmail.com").success).toBe(false);
  });

  it("kosong dan terlalu panjang ditolak", () => {
    expect(parse("   ").success).toBe(false);
    expect(parse(`${"a".repeat(95)}@x.com`).success).toBe(false);
  });
});

describe("normalizeContact", () => {
  it("menentukan type otomatis", () => {
    expect(normalizeContact("Sinta@Mail.com")).toEqual({ type: "email", value: "sinta@mail.com" });
    expect(normalizeContact("62 812 9876 5432")).toEqual({ type: "number", value: "6281298765432" });
  });
});
