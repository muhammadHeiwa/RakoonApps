/**
 * /gacha: mini game, bot mengirim satu gambar acak dari GACHA_POOL (hardcode, tanpa database).
 * Mengikuti alur deferred yang sama dengan command lain; balasan publik di channel.
 */
import { randomInt } from "node:crypto";
import { GACHA_POOL, type GachaPrize } from "../gacha-pool";
import { EMBED_COLOR, FOOTER, LIMIT, truncate, type CommandContext, type CommandReply } from "./shared";

export const GACHA_EMPTY = "Hadiah gacha belum disiapkan. Coba lagi nanti ya!";

export function gachaCommand(
  ctx: Pick<CommandContext, "userId">,
  pool: readonly GachaPrize[] = GACHA_POOL,
  pick: (max: number) => number = randomInt,
): CommandReply {
  if (pool.length === 0) return { content: GACHA_EMPTY };
  const prize = pool[pick(pool.length)]!;
  return {
    embeds: [
      {
        title: truncate(prize.name, LIMIT.title),
        description: `<@${ctx.userId}> menarik gacha dan mendapatkan **${prize.name}**!`,
        image: { url: prize.imageUrl },
        color: EMBED_COLOR,
        footer: FOOTER,
      },
    ],
  };
}
