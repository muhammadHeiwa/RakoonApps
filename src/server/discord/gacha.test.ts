/** Tes /gacha: pilihan acak dari daftar hardcode, daftar kosong, dan isi GACHA_POOL valid. */
import { describe, expect, it } from "vitest";
import { GACHA_POOL } from "./gacha-pool";
import { GACHA_EMPTY, gachaCommand } from "./handlers/gacha";
import { LIMIT } from "./handlers/shared";

const pool = [
  { name: "Hadiah A", imageUrl: "https://contoh.com/a.png" },
  { name: "Hadiah B", imageUrl: "https://contoh.com/b.png" },
];

describe("gachaCommand", () => {
  it("mengirim gambar hadiah yang terpilih dan menyebut pemanggil", () => {
    const reply = gachaCommand({ userId: "444444444444444444" }, pool, () => 1);
    expect(reply.embeds).toHaveLength(1);
    expect(reply.embeds![0]).toMatchObject({
      title: "Hadiah B",
      image: { url: "https://contoh.com/b.png" },
    });
    expect(reply.embeds![0]!.description).toContain("<@444444444444444444>");
  });

  it("pilihan acak selalu di dalam daftar", () => {
    const names = new Set(Array.from({ length: 50 }, () => gachaCommand({ userId: "1" }, pool).embeds![0]!.title));
    for (const name of names) expect(pool.map((p) => p.name)).toContain(name);
  });

  it("daftar kosong -> pesan belum disiapkan", () => {
    expect(gachaCommand({ userId: "1" }, [])).toEqual({ content: GACHA_EMPTY });
  });

  it("GACHA_POOL: nama terisi dan URL gambar https", () => {
    for (const prize of GACHA_POOL) {
      expect(prize.name.trim().length).toBeGreaterThan(0);
      expect(prize.name.length).toBeLessThanOrEqual(LIMIT.title);
      expect(new URL(prize.imageUrl).protocol).toBe("https:");
    }
  });
});
