import "server-only";
import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
  Routes,
  type APIChannel,
  type APIMessage,
  type APIUser,
  type RESTPostAPIChannelMessageJSONBody,
  type RESTPostAPIGuildChannelJSONBody,
} from "discord-api-types/v10";
import { callDiscord, DISCORD_UNKNOWN_CHANNEL, DiscordServiceError } from "./client";

/**
 * Operasi tiket Discord. Aplikasi hanya MEMBUAT channel, MENGIRIM pesan tulisan admin, dan
 * MENGHAPUS channel. Tidak ada pembacaan isi pesan channel (kredensial pelanggan ada di sana).
 */

export const DISCORD_MESSAGE_MAX = 2000;

const TICKET_ACCESS = PermissionFlagsBits.ViewChannel | PermissionFlagsBits.SendMessages | PermissionFlagsBits.ReadMessageHistory;
const BOT_ACCESS = PermissionFlagsBits.ViewChannel | PermissionFlagsBits.SendMessages | PermissionFlagsBits.ManageChannels;

/** Nama channel Discord: huruf kecil, angka, dan tanda hubung, maks 100 karakter. */
export function ticketChannelName(orderCode: string, accountLabel: string): string {
  const slug = `${orderCode}-${accountLabel}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, 100) || "tiket";
}

let cachedBotId: string | null = null;

/**
 * Buat channel privat di kategori tiket. Yang bisa melihat: pelanggan, role admin, dan bot.
 * Memastikan pelanggan sudah bergabung ke server agar pesan error jelas.
 */
export async function createTicketChannel(input: { name: string; topic: string; customerDiscordId: string }) {
  return callDiscord(async (rest, config) => {
    // 10007 Unknown Member -> "pelanggan belum bergabung"
    await rest.get(Routes.guildMember(config.guildId, input.customerDiscordId));
    cachedBotId ??= ((await rest.get(Routes.user())) as APIUser).id;

    const body: RESTPostAPIGuildChannelJSONBody = {
      name: input.name,
      type: ChannelType.GuildText,
      parent_id: config.categoryId,
      topic: input.topic.slice(0, 1024),
      permission_overwrites: [
        { id: config.guildId, type: OverwriteType.Role, deny: PermissionFlagsBits.ViewChannel.toString() },
        { id: config.adminRoleId, type: OverwriteType.Role, allow: TICKET_ACCESS.toString() },
        { id: input.customerDiscordId, type: OverwriteType.Member, allow: TICKET_ACCESS.toString() },
        { id: cachedBotId, type: OverwriteType.Member, allow: BOT_ACCESS.toString() },
      ],
    };
    const channel = (await rest.post(Routes.guildChannels(config.guildId), {
      body,
      reason: "Tiket pesanan RakoonApps",
    })) as APIChannel;
    return channel.id;
  });
}

/**
 * Kirim pesan tulisan admin ke channel tiket. Mention dibatasi: hanya pelanggan yang di-mention
 * bila diminta; @everyone/@here/role di isi pesan tidak memicu notifikasi.
 */
export async function sendTicketMessage(channelId: string, content: string, mentionUserId?: string | null) {
  const text = mentionUserId ? `<@${mentionUserId}> ${content}` : content;
  const body: RESTPostAPIChannelMessageJSONBody = {
    content: text.slice(0, DISCORD_MESSAGE_MAX),
    allowed_mentions: { parse: [], users: mentionUserId ? [mentionUserId] : [] },
  };
  return callDiscord(async (rest) => {
    const message = (await rest.post(Routes.channelMessages(channelId), { body })) as APIMessage;
    return message.id;
  });
}

/** Hapus channel tiket. Channel yang sudah tidak ada dianggap berhasil. */
export async function deleteTicketChannel(channelId: string): Promise<"deleted" | "already_gone"> {
  try {
    await callDiscord((rest) => rest.delete(Routes.channel(channelId), { reason: "Tiket pesanan ditutup" }));
    return "deleted";
  } catch (err) {
    if (err instanceof DiscordServiceError && err.discordCode === DISCORD_UNKNOWN_CHANNEL) return "already_gone";
    throw err;
  }
}
