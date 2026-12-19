import { describe, expect, it } from "vitest";
import { gameUidSchema, normalizeGameUid } from "./game-uid";

const errorOf = (input: string) => gameUidSchema.safeParse(input).error?.issues.map((issue) => issue.message);

describe("gameUidSchema", () => {
  it("hanya pemisah yang dibuang, angka 0 di depan tetap", () => {
    expect(normalizeGameUid(" 800 123-456 ")).toBe("800123456");
    expect(gameUidSchema.parse(" 800.123.456 ")).toBe("800123456");
    expect(gameUidSchema.parse("0012345")).toBe("0012345");
  });

  it("5–20 digit", () => {
    expect(gameUidSchema.parse("12345")).toBe("12345");
    expect(gameUidSchema.parse("1".repeat(20))).toHaveLength(20);
    expect(errorOf("1234")).toEqual(["UID game 5–20 digit."]);
    expect(errorOf("1".repeat(21))).toEqual(["UID game 5–20 digit."]);
  });

  it("kosong, huruf, dan email ditolak", () => {
    expect(errorOf("   ")).toEqual(["UID game wajib diisi."]);
    expect(errorOf("80012345a")).toEqual(["UID game hanya boleh berisi angka."]);
    expect(errorOf("nama@contoh.com")).toEqual(["UID game hanya boleh berisi angka."]);
  });
});
