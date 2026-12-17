import "server-only";
import type { APIEmbed, APIEmbedField } from "discord-api-types/v10";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import { DETAIL_STATUS_META, ORDER_STATUS_META, PAYMENT_METHOD_LABELS } from "@/lib/status";
import { findOrderForDiscord, type DiscordOrder } from "@/server/services/discord-commands";
import { OPTION } from "../commands";
import {
  canSeeOrder,
  EMBED_COLOR,
  embedLength,
  FOOTER,
  joinLines,
  LIMIT,
  ORDER_NOT_FOUND,
  truncate,
  type CommandContext,
  type CommandReply,
} from "./shared";

const ORDER_CODE = /^[A-Z0-9]{5,30}$/;

/** /cek-pesanan kode:<kode> — hanya pemilik pesanan (akun Discord order) atau admin. */
export async function checkOrderCommand(ctx: CommandContext): Promise<CommandReply> {
  const code = (ctx.options[OPTION.orderCode] ?? "").trim().toUpperCase();
  if (!ORDER_CODE.test(code)) return { content: ORDER_NOT_FOUND };
  const order = await findOrderForDiscord(code);
  if (!order || !canSeeOrder(ctx, order.discordUserId)) return { content: ORDER_NOT_FOUND };
  return { embeds: [buildOrderEmbed(order)] };
}

type Detail = DiscordOrder["details"][number];

function qtyLabel(detail: Detail): string {
  if (detail.progressTracking === "weekly") return `${detail.qty} minggu`;
  if (detail.unit === "day") return `${detail.qty} hari`;
  return `×${detail.qty}`;
}

const detailLine = (detail: Detail, child: boolean) =>
  `${child ? "\u2003└ " : "• "}${detail.productName} ${qtyLabel(detail)} — ${DETAIL_STATUS_META[detail.detailStatus].label}`;

/** Baris item per akun; isi paket (parent_detail_id) menjorok di bawah paketnya. */
export function accountLines(order: DiscordOrder, orderAccountId: number): string[] {
  const details = order.details.filter((d) => d.orderAccountId === orderAccountId);
  return details
    .filter((d) => d.parentDetailId === null)
    .flatMap((parent) => [
      detailLine(parent, false),
      ...details.filter((d) => d.parentDetailId === parent.orderDetailId).map((child) => detailLine(child, true)),
    ]);
}

function paymentText(order: DiscordOrder): string {
  if (!order.paymentMethod || !order.paymentDate) return "Belum dibayar";
  return `Lunas · ${PAYMENT_METHOD_LABELS[order.paymentMethod]} · ${formatDateTimeLabel(order.paymentDate)}`;
}

export function buildOrderEmbed(order: DiscordOrder): APIEmbed {
  const summary: APIEmbedField[] = [
    { name: "Status", value: ORDER_STATUS_META[order.orderStatus].label, inline: true },
    { name: "Game", value: order.gameName, inline: true },
    { name: "Total", value: formatRupiah(order.totalPrice), inline: true },
    { name: "Tanggal pesan", value: formatDateTimeLabel(order.orderDate), inline: true },
    {
      name: "Estimasi selesai",
      value: order.estimatedCompletion ? formatDateTimeLabel(order.estimatedCompletion) : "Belum ditentukan",
      inline: true,
    },
    { name: "Pembayaran", value: paymentText(order), inline: false },
  ];
  const embed: APIEmbed = {
    title: truncate(`Pesanan ${order.orderCode}`, LIMIT.title),
    color: EMBED_COLOR,
    fields: summary,
    footer: FOOTER,
  };

  // Satu field per akun game, selama masih muat dalam batas jumlah field dan 6000 karakter.
  const reserve = 60; // ruang untuk field ringkasan "akun lainnya"
  for (const [index, account] of order.accounts.entries()) {
    const field: APIEmbedField = {
      name: truncate(`Akun: ${account.accountLabel}`, LIMIT.fieldName),
      value: joinLines(accountLines(order, account.orderAccountId), LIMIT.fieldValue) || "-",
    };
    const remaining = order.accounts.length - index;
    const fits =
      embed.fields!.length + 1 < LIMIT.fields &&
      embedLength(embed) + field.name.length + field.value.length + reserve <= LIMIT.total;
    if (!fits) {
      embed.fields!.push({ name: "Akun lainnya", value: `… dan ${remaining} akun lagi` });
      break;
    }
    embed.fields!.push(field);
  }
  return embed;
}
