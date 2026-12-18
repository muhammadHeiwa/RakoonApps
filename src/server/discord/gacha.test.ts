/** Tes /gacha: pilihan berbobot (chance), daftar kosong, dan isi GACHA_POOL valid. */
import { describe, expect, it } from "vitest";
import { formatPercent } from "@/lib/format";
import { GACHA_POOL, GACHA_RARITIES } from "./gacha-pool";
import { cryptoRandom, GACHA_EMPTY, gachaCommand, pickPrize, prizeWeight, rarityOf } from "./handlers/gacha";
import { LIMIT } from "./handlers/shared";

const rare = {
  name: "Langka",
  imageUrl: "https://contoh.com/langka.png",
  rarity: "legendary" as const,
  description: "Hanya untuk yang beruntung!",
  chance: 1,
};
const common = { name: "Biasa", imageUrl: "https://contoh.com/biasa.png", chance: 9 };
const pool = [rare, common];

describe("pickPrize", () => {
  it("memetakan angka acak ke rentang bobot", () => {
    // total 10: [0, 1) → Langka, [1, 10) → Biasa
    expect(pickPrize(pool, () => 0)?.prize).toBe(rare);
    expect(pickPrize(pool, () => 0.099)?.prize).toBe(rare);
    expect(pickPrize(pool, () => 0.1)?.prize).toBe(common);
    expect(pickPrize(pool, () => 0.999999)?.prize).toBe(common);
    expect(pickPrize(pool, () => 0)?.percent).toBeCloseTo(10);
    expect(pickPrize(pool, () => 0.5)?.percent).toBeCloseTo(90);
  });

  it("chance bawaan 1; chance 0, negatif, atau NaN tidak pernah keluar", () => {
    const noChance = { name: "Tanpa chance", imageUrl: "https://contoh.com/a.png" };
    const off = { name: "Mati", imageUrl: "https://contoh.com/b.png", chance: 0 };
    const bad = { name: "Salah", imageUrl: "https://contoh.com/c.png", chance: Number.NaN };
    expect(prizeWeight(noChance)).toBe(1);
    expect(prizeWeight({ ...off, chance: -3 })).toBe(0);
    for (const r of [0, 0.3, 0.7, 0.999999]) {
      expect(pickPrize([off, noChance, bad], () => r)?.prize).toBe(noChance);
    }
    expect(pickPrize([off, bad], () => 0.5)).toBeNull();
  });

  it("distribusi dengan crypto random mendekati bobot", () => {
    const runs = 20000;
    let rareCount = 0;
    for (let i = 0; i < runs; i++) if (pickPrize(pool, cryptoRandom)?.prize === rare) rareCount++;
    expect(rareCount / runs).toBeGreaterThan(0.08);
    expect(rareCount / runs).toBeLessThan(0.12);
  });
});

describe("gachaCommand", () => {
  it("embed: rarity, judul, deskripsi, pemanggil, peluang, gambar, warna rarity", () => {
    const reply = gachaCommand({ userId: "444444444444444444" }, pool, () => 0);
    expect(reply.embeds![0]).toMatchObject({
      author: { name: "★★★★★★ Legendary" },
      title: "Langka",
      description: "Hanya untuk yang beruntung!\n\n<@444444444444444444> mendapatkan hadiah ini!",
      fields: [{ name: "Peluang", value: "10%", inline: true }],
      image: { url: "https://contoh.com/langka.png" },
      color: GACHA_RARITIES.legendary.color,
    });
  });

  it("tanpa rarity/deskripsi: common dan hanya baris pemanggil", () => {
    const reply = gachaCommand({ userId: "1" }, pool, () => 0.5);
    expect(reply.embeds![0]).toMatchObject({
      author: { name: "★ Common" },
      title: "Biasa",
      description: "<@1> mendapatkan hadiah ini!",
      color: GACHA_RARITIES.common.color,
    });
  });

  it("daftar kosong atau semua chance 0 -> pesan belum disiapkan", () => {
    expect(gachaCommand({ userId: "1" }, [])).toEqual({ content: GACHA_EMPTY });
    expect(gachaCommand({ userId: "1" }, [{ ...rare, chance: 0 }])).toEqual({ content: GACHA_EMPTY });
  });

  it("GACHA_POOL: nama terisi, URL gambar https, chance angka > 0", () => {
    for (const prize of GACHA_POOL) {
      expect(prize.name.trim().length).toBeGreaterThan(0);
      expect(prize.name.length).toBeLessThanOrEqual(LIMIT.title);
      expect(new URL(prize.imageUrl).protocol).toBe("https:");
      if (prize.chance !== undefined) expect(prizeWeight(prize)).toBeGreaterThan(0);
      if (prize.rarity !== undefined) expect(Object.hasOwn(GACHA_RARITIES, prize.rarity)).toBe(true);
      expect(rarityOf(prize)).toBeDefined();
    }
  });
});

describe("formatPercent", () => {
  it("gaya Indonesia, maks 2 desimal", () => {
    expect(formatPercent(10)).toBe("10%");
    expect(formatPercent(2.5)).toBe("2,5%");
    expect(formatPercent(100 / 3)).toBe("33,33%");
  });
});
