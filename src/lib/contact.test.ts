import { describe, expect, it } from "vitest";
import { contactSchema, normalizeContact, normalizePhone } from "./contact";

const parse = (input: string) => contactSchema.safeParse(input);

describe("normalizePhone", () => {
  it("08…, 62…, +62…, dan 8… menjadi format 08", () => {
    expect(normalizePhone("0812 3456 7890")).toBe("081234567890");
    expect(normalizePhone("6281234567890")).toBe("081234567890");
    expect(normalizePhone("+62 812-3456-7890")).toBe("081234567890");
    expect(normalizePhone("81234567890")).toBe("081234567890");
  });
});

describe("contactSchema", () => {
  it("nomor HP: type whatsapp, dinormalisasi", () => {
    expect(parse("+62 812-3456-7890").data).toEqual({ type: "whatsapp", value: "081234567890" });
    expect(parse("(0812) 3456.7890").data).toEqual({ type: "whatsapp", value: "081234567890" });
  });

  it("nomor HP: panjang 10–14 digit", () => {
    expect(parse("0812345678").success).toBe(true); // 10 digit
    expect(parse("08123456789012").success).toBe(true); // 14 digit
    expect(parse("081234567").success).toBe(false); // 9 digit
    expect(parse("081234567890123").success).toBe(false); // 15 digit
  });

  it("nomor HP: menolak huruf", () => {
    expect(parse("0812abc7890").error?.issues[0]?.message).toContain("hanya boleh berisi angka");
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
    expect(normalizeContact("62 812 9876 5432")).toEqual({ type: "whatsapp", value: "081298765432" });
  });
});
