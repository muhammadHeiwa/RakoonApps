/**
 * Tipe & helper bersama handler slash command. Handler hanya menyusun balasan dari data DB;
 * pengiriman (defer + edit balasan) diatur src/server/discord/interactions.ts.
 */
import type { APIEmbed } from "discord-api-types/v10";
import { EMBED_COLOR_PRIMARY } from "../messages";

export type CommandContext = {
  /** Discord user id pemanggil. */
  userId: string;
  /** Pemanggil punya role DISCORD_ADMIN_ROLE_ID. */
  isAdmin: boolean;
  channelId: string | null;
  /** Nilai opsi command (sudah berupa string). */
  options: Record<string, string>;
  /** Tanggal hari ini (Asia/Jakarta, yyyy-MM-dd). */
  today: string;
  /** DOMAIN_URL (untuk link ke website), null bila tidak diisi. */
  domainUrl: string | null;
};

export type CommandReply = { content?: string; embeds?: APIEmbed[] };

/** Pesan yang sama untuk kode salah dan pesanan milik orang lain, agar kode tidak bisa ditebak. */
export const ORDER_NOT_FOUND = "Pesanan tidak ditemukan. Periksa lagi kode pesanannya.";

/** Pesanan boleh dilihat oleh akun Discord pesanan itu (tb_order.discord_user_id) atau admin. */
export const canSeeOrder = (ctx: CommandContext, orderDiscordUserId: string | null) =>
  ctx.isAdmin || (orderDiscordUserId !== null && orderDiscordUserId === ctx.userId);

export const FOOTER = { text: "RakoonApps · Jasa joki game" };
export const EMBED_COLOR = EMBED_COLOR_PRIMARY;

// ------------------------------------------------------------------ batas embed Discord
// https://discord.com/developers/docs/resources/message#embed-object-embed-limits
export const LIMIT = {
  title: 256,
  description: 4096,
  fields: 25,
  fieldName: 256,
  fieldValue: 1024,
  embeds: 10,
  /** Total karakter semua embed dalam satu pesan. */
  total: 6000,
} as const;

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Gabungkan baris sampai batas karakter; sisanya diringkas "… dan N lainnya". */
export function joinLines(lines: string[], max: number): string {
  const kept: string[] = [];
  let length = 0;
  for (const [index, line] of lines.entries()) {
    const rest = lines.length - index;
    const suffix = `… dan ${rest} lainnya`;
    const next = length + (kept.length > 0 ? 1 : 0) + line.length;
    // Sisakan ruang untuk baris ringkasan bila masih ada baris setelah ini.
    const reserve = rest > 1 ? suffix.length + 1 : 0;
    if (next + reserve > max) {
      kept.push(suffix);
      return truncate(kept.join("\n"), max);
    }
    kept.push(line);
    length = next;
  }
  return truncate(kept.join("\n"), max);
}

/** Jumlah karakter embed yang dihitung Discord untuk batas 6000. */
export function embedLength(embed: APIEmbed): number {
  return (
    (embed.title?.length ?? 0) +
    (embed.description?.length ?? 0) +
    (embed.footer?.text.length ?? 0) +
    (embed.author?.name.length ?? 0) +
    (embed.fields ?? []).reduce((sum, field) => sum + field.name.length + field.value.length, 0)
  );
}

/** URL website dari DOMAIN_URL (path opsional); null bila kosong / tidak valid. */
export function siteUrl(domainUrl: string | null, path = "/"): string | null {
  if (!domainUrl) return null;
  try {
    const url = new URL(path, domainUrl.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
