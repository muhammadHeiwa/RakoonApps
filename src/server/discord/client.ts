import "server-only";
import { DiscordAPIError, HTTPError, RateLimitError, REST } from "@discordjs/rest";
import { z } from "zod";
import { ServiceError } from "@/server/services/errors";

/**
 * Klien Discord REST (tanpa proses bot/gateway). Lihat .claude/rules/discord.md.
 * Token tidak pernah ditampilkan atau di-log; semua error diubah ke ServiceError berpesan jelas.
 */

const snowflake = z.string().regex(/^\d{17,20}$/);
const configSchema = z.object({
  DISCORD_BOT_TOKEN: z.string().min(50),
  DISCORD_GUILD_ID: snowflake,
  DISCORD_TICKET_CATEGORY_ID: snowflake,
  DISCORD_ADMIN_ROLE_ID: snowflake,
});

export type DiscordConfig = { token: string; guildId: string; categoryId: string; adminRoleId: string };

export function getDiscordConfig(): DiscordConfig {
  const parsed = configSchema.safeParse(process.env);
  if (!parsed.success) {
    // Hanya nama variabel yang disebut, bukan nilainya.
    const missing = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))].join(", ");
    throw new ServiceError(`Integrasi Discord belum dikonfigurasi dengan benar (cek ${missing} di .env).`);
  }
  const env = parsed.data;
  return {
    token: env.DISCORD_BOT_TOKEN,
    guildId: env.DISCORD_GUILD_ID,
    categoryId: env.DISCORD_TICKET_CATEGORY_ID,
    adminRoleId: env.DISCORD_ADMIN_ROLE_ID,
  };
}

export function isDiscordConfigured(): boolean {
  return configSchema.safeParse(process.env).success;
}

const globalForDiscord = globalThis as unknown as { discordRest?: REST; discordRestToken?: string };

/** Instans REST tunggal. Antrean & retry rate limit Discord ditangani @discordjs/rest. */
export function getRest(config: DiscordConfig = getDiscordConfig()): REST {
  if (!globalForDiscord.discordRest || globalForDiscord.discordRestToken !== config.token) {
    globalForDiscord.discordRest = new REST({ version: "10", timeout: 15_000 }).setToken(config.token);
    globalForDiscord.discordRestToken = config.token;
  }
  return globalForDiscord.discordRest;
}

/** Kode error JSON Discord yang sering muncul (https://discord.com/developers/docs/topics/opcodes-and-status-codes). */
const DISCORD_ERRORS: Record<number, string> = {
  10003: "Channel tiket tidak ditemukan di Discord (mungkin sudah dihapus manual).",
  10004: "Server Discord tidak ditemukan. Cek DISCORD_GUILD_ID dan pastikan bot sudah diundang.",
  10007: "Pelanggan belum bergabung ke server Discord toko. Minta pelanggan join dulu.",
  10011: "Role admin tidak ditemukan. Cek DISCORD_ADMIN_ROLE_ID.",
  10013: "Pengguna Discord tidak ditemukan. Cek Discord ID pelanggan.",
  50001: "Bot tidak punya akses. Pastikan bot bisa melihat kategori tiket.",
  50013: "Bot kekurangan izin (butuh Manage Channels, View Channels, Send Messages, Read Message History).",
  50035: "Data yang dikirim ke Discord ditolak (cek kategori tiket dan isi pesan).",
};

export const DISCORD_UNKNOWN_CHANNEL = 10003;

/** ServiceError dari Discord, membawa kode error JSON Discord (bila ada). */
export class DiscordServiceError extends ServiceError {
  constructor(
    message: string,
    readonly discordCode: number | null = null,
  ) {
    super(message);
  }
}

/** Ubah error Discord menjadi ServiceError. Isi request (pesan admin) dan token tidak ikut. */
export function toDiscordServiceError(err: unknown): ServiceError {
  if (err instanceof ServiceError) return err;
  if (err instanceof DiscordAPIError) {
    if (err.status === 401) return new DiscordServiceError("Token bot Discord tidak valid. Cek DISCORD_BOT_TOKEN.");
    const code = typeof err.code === "number" ? err.code : null;
    const known = code !== null ? DISCORD_ERRORS[code] : undefined;
    return new DiscordServiceError(known ?? `Discord menolak permintaan (kode ${err.code}, status ${err.status}).`, code);
  }
  if (err instanceof RateLimitError) {
    return new ServiceError(`Terkena rate limit Discord. Coba lagi dalam ${Math.ceil(err.retryAfter / 1000)} detik.`);
  }
  if (err instanceof HTTPError) {
    return new ServiceError(`Discord sedang bermasalah (status ${err.status}). Coba lagi nanti.`);
  }
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
    return new ServiceError("Discord tidak merespons (timeout). Coba lagi nanti.");
  }
  return new ServiceError("Gagal menghubungi Discord. Cek koneksi internet server.");
}

/** Jalankan panggilan Discord; error apa pun keluar sebagai ServiceError yang aman ditampilkan. */
export async function callDiscord<T>(fn: (rest: REST, config: DiscordConfig) => Promise<T>): Promise<T> {
  const config = getDiscordConfig();
  try {
    return await fn(getRest(config), config);
  } catch (err) {
    throw toDiscordServiceError(err);
  }
}
