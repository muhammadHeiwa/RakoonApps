/**
 * Penyusun pesan Discord (fungsi murni, tanpa request). Pesan dikirim sebagai embed agar rapi.
 * Mention pelanggan ditaruh di `content` (mention di embed tidak memberi notifikasi) dan
 * `allowed_mentions` dibatasi ke pelanggan saja.
 *
 * Pesan sambutan otomatis saat tiket dibuat adalah permintaan pemilik (berisi kode order dan
 * langkah cek pesanan). Pesan update/broadcast tetap ditulis admin.
 */
import {
  ButtonStyle,
  ComponentType,
  type APIEmbed,
  type RESTPostAPIChannelMessageJSONBody,
} from "discord-api-types/v10";
import { formatRupiah } from "@/lib/format";

/** Warna token brand (design.md): primary #17734F, secondary #2563C9. */
export const EMBED_COLOR_PRIMARY = 0x17734f;
export const EMBED_COLOR_SECONDARY = 0x2563c9;

const FOOTER = { text: "RakoonApps · Jasa joki game" };

/** URL halaman cek pesanan dari DOMAIN_URL; null bila tidak diisi / tidak valid. */
export function orderCheckUrl(domainUrl: string | undefined | null): string | null {
  if (!domainUrl) return null;
  try {
    const url = new URL("/cek-pesanan", domainUrl.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function withMention(
  body: Omit<RESTPostAPIChannelMessageJSONBody, "allowed_mentions" | "content">,
  mentionUserId: string | null,
): RESTPostAPIChannelMessageJSONBody {
  return {
    ...body,
    ...(mentionUserId ? { content: `<@${mentionUserId}>` } : {}),
    allowed_mentions: { parse: [], users: mentionUserId ? [mentionUserId] : [] },
  };
}

const linkButtonRow = (url: string, label: string) => ({
  type: ComponentType.ActionRow as const,
  components: [{ type: ComponentType.Button as const, style: ButtonStyle.Link as const, label, url }],
});

export type WelcomeInput = {
  orderCode: string;
  accountLabel: string;
  gameName: string;
  customerDiscordId: string;
  checkUrl: string | null;
  /** Pesan tambahan opsional dari admin. */
  note?: string | null;
};

/** Pesan pertama di tiket: tag pelanggan, kode order, dan langkah cek status di website. */
export function buildWelcomeMessage(input: WelcomeInput): RESTPostAPIChannelMessageJSONBody {
  const steps = [
    `1. Buka ${input.checkUrl ? `[halaman Cek pesanan](${input.checkUrl})` : "halaman **Cek pesanan** di website RakoonApps"}`,
    `2. Masukkan kode order \`${input.orderCode}\``,
    "3. Masukkan UID game utama yang kamu daftarkan saat order",
    "4. Tekan **Cek pesanan** untuk melihat status dan progres",
  ].join("\n");

  const embed: APIEmbed = {
    color: EMBED_COLOR_PRIMARY,
    title: `Tiket pesanan ${input.orderCode}`,
    ...(input.checkUrl ? { url: input.checkUrl } : {}),
    description: `Halo <@${input.customerDiscordId}>, terima kasih sudah order di **RakoonApps**!\nTiket ini khusus untuk akun **${input.accountLabel}**.`,
    fields: [
      { name: "Kode order", value: `\`${input.orderCode}\``, inline: true },
      { name: "Akun", value: input.accountLabel, inline: true },
      { name: "Game", value: input.gameName, inline: true },
      { name: "Cara cek status pesanan", value: steps },
      ...(input.note ? [{ name: "Pesan dari admin", value: input.note.slice(0, 1024) }] : []),
    ],
    footer: FOOTER,
    timestamp: new Date().toISOString(),
  };

  return withMention(
    {
      embeds: [embed],
      ...(input.checkUrl ? { components: [linkButtonRow(input.checkUrl, "Cek status pesanan")] } : {}),
    },
    input.customerDiscordId,
  );
}

export type UpdateInput = {
  orderCode: string;
  accountLabel: string;
  /** Pesan tulisan admin (apa adanya). */
  message: string;
  mentionUserId: string | null;
  checkUrl: string | null;
};

/** Pesan update/broadcast tulisan admin, dibungkus embed. */
export function buildUpdateMessage(input: UpdateInput): RESTPostAPIChannelMessageJSONBody {
  const embed: APIEmbed = {
    color: EMBED_COLOR_SECONDARY,
    author: { name: `Update pesanan ${input.orderCode}` },
    description: input.message,
    footer: { text: `${input.accountLabel} · RakoonApps` },
    timestamp: new Date().toISOString(),
  };
  return withMention(
    {
      embeds: [embed],
      ...(input.checkUrl ? { components: [linkButtonRow(input.checkUrl, "Cek status pesanan")] } : {}),
    },
    input.mentionUserId,
  );
}

/** Escape karakter markdown Discord pada teks isian pelanggan (nama, username). */
export function escapeMarkdown(text: string): string {
  return text.replace(/([\\*_~`|>#[\]()-])/g, "\\$1");
}

export type NewOrderItem = { productName: string; qty: number };

export type NewOrderNotificationInput = {
  orderCode: string;
  customerName: string;
  discordUsername: string | null;
  gameName: string;
  totalPrice: string;
  /** Label tanggal pesan (formatDateTimeLabel). */
  orderDateLabel: string;
  /** Item tingkat atas saja (isi paket tidak ikut). */
  items: NewOrderItem[];
  /** Link ke detail order di panel admin; null bila DOMAIN_URL kosong. */
  adminUrl: string | null;
};

const ITEM_LIMIT = 1024;

/**
 * Notifikasi channel admin saat ada self order baru. Tanpa UID game (kode + UID = akses Cek pesanan)
 * dan tanpa mention apa pun.
 */
export function buildNewOrderNotification(input: NewOrderNotificationInput): RESTPostAPIChannelMessageJSONBody {
  const lines = input.items.map((item) => `• ${escapeMarkdown(item.productName)} ×${item.qty}`);
  let itemText = "";
  for (const [index, line] of lines.entries()) {
    const more = `… dan ${lines.length - index} lainnya`;
    const next = itemText ? `${itemText}\n${line}` : line;
    if (next.length + (index < lines.length - 1 ? more.length + 1 : 0) > ITEM_LIMIT) {
      itemText = itemText ? `${itemText}\n${more}` : more;
      break;
    }
    itemText = next;
  }

  const embed: APIEmbed = {
    color: EMBED_COLOR_SECONDARY,
    title: `Pesanan baru: ${input.orderCode}`,
    ...(input.adminUrl ? { url: input.adminUrl } : {}),
    description: "Self order masuk dan menunggu pembayaran.",
    fields: [
      { name: "Pelanggan", value: escapeMarkdown(input.customerName).slice(0, 1024), inline: true },
      { name: "Discord", value: input.discordUsername ? escapeMarkdown(input.discordUsername) : "-", inline: true },
      { name: "Game", value: input.gameName, inline: true },
      { name: "Item", value: itemText || "-" },
      { name: "Total", value: formatRupiah(input.totalPrice), inline: true },
      { name: "Dipesan", value: input.orderDateLabel, inline: true },
    ],
    footer: FOOTER,
  };
  return {
    embeds: [embed],
    ...(input.adminUrl ? { components: [linkButtonRow(input.adminUrl, "Buka di panel admin")] } : {}),
    allowed_mentions: { parse: [] },
  };
}

/** URL detail order di panel admin dari DOMAIN_URL; null bila tidak diisi / tidak valid. */
export function adminOrderUrl(domainUrl: string | undefined | null, orderId: number): string | null {
  if (!domainUrl) return null;
  try {
    const url = new URL(`/admin/orders/${orderId}`, domainUrl.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
