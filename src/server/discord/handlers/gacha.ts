/**
 * /gacha: mini game, bot mengirim satu gambar acak dari GACHA_POOL (hardcode, tanpa database).
 * Peluang tiap hadiah = chance / total chance (chance bawaan 1). Hadiah dengan chance tidak valid
 * (≤ 0, bukan angka) tidak pernah keluar.
 * Mengikuti alur deferred yang sama dengan command lain; balasan publik di channel.
 */
import { randomInt } from "node:crypto";
import { formatPercent } from "@/lib/format";
import { GACHA_COOLDOWN_SECONDS, GACHA_POOL, GACHA_RARITIES, type GachaPrize } from "../gacha-pool";
import { FOOTER, LIMIT, siteUrl, truncate, type CommandContext, type CommandReply } from "./shared";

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

// ------------------------------------------------------------------ cooldown per user
/**
 * Cooldown di memori proses (pm2 fork, 1 instance; lihat deploy/ecosystem.config.cjs).
 * Ter-reset saat restart. Entri kedaluwarsa dibersihkan agar Map tidak terus membesar.
 */
export function createCooldown(seconds: number) {
  const readyAt = new Map<string, number>();
  return {
    /** Kosong bila boleh main (sekaligus memulai cooldown); selain itu waktu (ms) kapan boleh lagi. */
    take(userId: string, nowMs: number): number | null {
      if (seconds <= 0) return null;
      const until = readyAt.get(userId);
      if (until !== undefined && until > nowMs) return until;
      if (readyAt.size >= 1000) for (const [id, at] of readyAt) if (at <= nowMs) readyAt.delete(id);
      readyAt.set(userId, nowMs + seconds * 1000);
      return null;
    },
  };
}

const gachaCooldown = createCooldown(GACHA_COOLDOWN_SECONDS);

/** "<t:…:R>" dirender Discord sebagai waktu relatif ("dalam 45 detik") di zona pengguna. */
export const cooldownMessage = (readyAtMs: number) =>
  `Tunggu dulu ya, kamu baru saja menarik gacha. Coba lagi <t:${Math.ceil(readyAtMs / 1000)}:R>.`;

/** Dicek sebelum balasan deferred: kena cooldown → balasan langsung (ephemeral), tanpa menarik gacha. */
export function gachaPrecheck(ctx: Pick<CommandContext, "userId">, nowMs: number, cooldown = gachaCooldown): CommandReply | null {
  const readyAt = cooldown.take(ctx.userId, nowMs);
  return readyAt === null ? null : { content: cooldownMessage(readyAt) };
}

// ------------------------------------------------------------------ gambar
/**
 * "/gacha/x.gif" (file di public/) → ${DOMAIN_URL}/gacha/x.gif; URL https dipakai apa adanya.
 * null bila path lokal tapi DOMAIN_URL belum diisi (embed tanpa gambar).
 */
export function prizeImageUrl(imageUrl: string, domainUrl: string | null): string | null {
  if (imageUrl.startsWith("/")) return siteUrl(domainUrl, imageUrl);
  return imageUrl;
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
  ctx: Pick<CommandContext, "userId" | "domainUrl">,
  pool: readonly GachaPrize[] = GACHA_POOL,
  random: () => number = cryptoRandom,
): CommandReply {
  const result = pickPrize(pool, random);
  if (!result) return { content: GACHA_EMPTY };
  const { prize, percent } = result;
  const rarity = rarityOf(prize);
  const description = prize.description?.trim();
  const winner = `<@${ctx.userId}> mendapatkan hadiah ini!`;
  const image = prizeImageUrl(prize.imageUrl, ctx.domainUrl);
  return {
    embeds: [
      {
        author: { name: rarityLabel(rarity) },
        title: truncate(prize.name, LIMIT.title),
        description: description ? `${truncate(description, PRIZE_DESCRIPTION_MAX)}\n\n${winner}` : winner,
        fields: [{ name: "Peluang", value: formatPercent(percent), inline: true }],
        ...(image ? { image: { url: image } } : {}),
        color: rarity.color,
        footer: FOOTER,
      },
    ],
  };
}
