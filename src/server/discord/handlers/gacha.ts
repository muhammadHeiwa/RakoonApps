/**
 * /gacha: mini game, bot mengirim satu gambar acak dari GACHA_POOL (hardcode, tanpa database).
 * Peluang tiap hadiah = chance / total chance (chance bawaan 1). Hadiah dengan chance tidak valid
 * (≤ 0, bukan angka) tidak pernah keluar.
 * Mengikuti alur deferred yang sama dengan command lain; balasan publik di channel.
 */
import { randomInt } from "node:crypto";
import { formatPercent } from "@/lib/format";
import { GACHA_POOL, type GachaPrize } from "../gacha-pool";
import { EMBED_COLOR, FOOTER, LIMIT, truncate, type CommandContext, type CommandReply } from "./shared";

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

export function gachaCommand(
  ctx: Pick<CommandContext, "userId">,
  pool: readonly GachaPrize[] = GACHA_POOL,
  random: () => number = cryptoRandom,
): CommandReply {
  const result = pickPrize(pool, random);
  if (!result) return { content: GACHA_EMPTY };
  const { prize, percent } = result;
  return {
    embeds: [
      {
        title: truncate(prize.name, LIMIT.title),
        description: `<@${ctx.userId}> menarik gacha dan mendapatkan **${prize.name}**!`,
        fields: [{ name: "Peluang", value: formatPercent(percent), inline: true }],
        image: { url: prize.imageUrl },
        color: EMBED_COLOR,
        footer: FOOTER,
      },
    ],
  };
}
