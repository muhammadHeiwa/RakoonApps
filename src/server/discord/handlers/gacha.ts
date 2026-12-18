/**
 * /gacha: mini game, bot mengirim satu gambar acak dari GACHA_POOL (hardcode, tanpa database).
 * Peluang tiap hadiah = chance / total chance (chance bawaan 1). Hadiah dengan chance tidak valid
 * (≤ 0, bukan angka) tidak pernah keluar.
 * Mengikuti alur deferred yang sama dengan command lain; balasan publik di channel.
 */
import { randomInt } from "node:crypto";
import { formatPercent } from "@/lib/format";
import { GACHA_POOL, GACHA_RARITIES, type GachaPrize } from "../gacha-pool";
import { FOOTER, LIMIT, truncate, type CommandContext, type CommandReply } from "./shared";

export const GACHA_EMPTY = "Hadiah gacha belum disiapkan. Coba lagi nanti ya!";

const RANDOM_RANGE = 2 ** 47;
/** Angka acak [0, 1) dari crypto (bukan Math.random). */
export const cryptoRandom = () => randomInt(RANDOM_RANGE) / RANDOM_RANGE;

/** Bobot hadiah: chance bawaan 1; nilai tidak valid dianggap 0 (tidak pernah keluar). */
export function prizeWeight(prize: GachaPrize): number {
  const chance = prize.chance ?? 1;
  return Number.isFinite(chance) && chance > 0 ? chance : 0;
}

/** Pilih hadiah berbobot; null bila tidak ada hadiah berbobot > 0. */
export function pickPrize(pool: readonly GachaPrize[], random: () => number): { prize: GachaPrize; percent: number } | null {
  const total = pool.reduce((sum, prize) => sum + prizeWeight(prize), 0);
  if (total <= 0) return null;
  let target = random() * total;
  let last: GachaPrize | null = null;
  for (const prize of pool) {
    const weight = prizeWeight(prize);
    if (weight === 0) continue;
    last = prize;
    if (target < weight) return { prize, percent: (weight / total) * 100 };
    target -= weight;
  }
  // Pembulatan floating point: jatuh ke hadiah berbobot terakhir.
  return { prize: last!, percent: (prizeWeight(last!) / total) * 100 };
}

/** Batas deskripsi hadiah di embed (sisa ruang untuk baris pemanggil). */
const PRIZE_DESCRIPTION_MAX = 1000;

/** Info rarity hadiah; rarity kosong/tidak dikenal → common. */
export function rarityOf(prize: GachaPrize) {
  const key = prize.rarity && Object.hasOwn(GACHA_RARITIES, prize.rarity) ? prize.rarity : "common";
  return GACHA_RARITIES[key];
}

/** "★★★★ Legendary" */
export const rarityLabel = (rarity: { label: string; stars: number }) => `${"★".repeat(rarity.stars)} ${rarity.label}`;

/**
 * Embed hasil gacha:
 *   rarity (baris kecil di atas) → judul → deskripsi hadiah → siapa yang mendapat → Peluang → gambar.
 * Warna garis embed mengikuti rarity.
 */
export function gachaCommand(
  ctx: Pick<CommandContext, "userId">,
  pool: readonly GachaPrize[] = GACHA_POOL,
  random: () => number = cryptoRandom,
): CommandReply {
  const result = pickPrize(pool, random);
  if (!result) return { content: GACHA_EMPTY };
  const { prize, percent } = result;
  const rarity = rarityOf(prize);
  const description = prize.description?.trim();
  const winner = `<@${ctx.userId}> mendapatkan hadiah ini!`;
  return {
    embeds: [
      {
        author: { name: rarityLabel(rarity) },
        title: truncate(prize.name, LIMIT.title),
        description: description ? `${truncate(description, PRIZE_DESCRIPTION_MAX)}\n\n${winner}` : winner,
        fields: [{ name: "Peluang", value: formatPercent(percent), inline: true }],
        image: { url: prize.imageUrl },
        color: rarity.color,
        footer: FOOTER,
      },
    ],
  };
}
