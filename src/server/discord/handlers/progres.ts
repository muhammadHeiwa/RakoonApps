import "server-only";
import type { APIEmbed, APIEmbedField } from "discord-api-types/v10";
import { formatDateLabel } from "@/lib/format";
import {
  daysBetweenInclusive,
  itemPeriod,
  lastLoggableDate,
  PROGRESS_TRACKING_LABELS,
  trackedEndDate,
  weeklySlots,
} from "@/lib/progress";
import { DETAIL_STATUS_META, ORDER_STATUS_META } from "@/lib/status";
import { findTicketAccount, listTrackedItems, type TrackedItem } from "@/server/services/discord-commands";
import {
  canSeeOrder,
  EMBED_COLOR,
  embedLength,
  FOOTER,
  LIMIT,
  ORDER_NOT_FOUND,
  truncate,
  type CommandContext,
  type CommandReply,
} from "./shared";

export const NOT_A_TICKET = "Perintah ini hanya bisa dipakai di tiket pesanan.";

/** /progres — di channel tiket: progres item harian & mingguan akun tiket itu. */
export async function progressCommand(ctx: CommandContext): Promise<CommandReply> {
  const account = ctx.channelId ? await findTicketAccount(ctx.channelId) : null;
  if (!account) return { content: NOT_A_TICKET };
  if (!canSeeOrder(ctx, account.discordUserId)) return { content: ORDER_NOT_FOUND };

  const items = await listTrackedItems(account.orderAccountId);
  if (items.length === 0) {
    return { content: `Akun ${account.accountLabel} (${account.orderCode}) tidak punya item joki harian atau mingguan.` };
  }
  const fields: APIEmbedField[] = items.slice(0, LIMIT.fields).map((item) => progressField(item, ctx.today));
  const embed: APIEmbed = {
    title: truncate(`Progres ${account.accountLabel}`, LIMIT.title),
    description: `Pesanan ${account.orderCode} · ${ORDER_STATUS_META[account.orderStatus].label}`,
    color: EMBED_COLOR,
    fields,
    footer: { text: `${FOOTER.text} · per ${formatDateLabel(ctx.today)}` },
  };
  // Batas 6000 karakter per pesan: buang item terakhir bila perlu, beri tahu sisanya.
  let hidden = items.length - fields.length;
  while (fields.length > 1 && embedLength(embed) > LIMIT.total - 40) {
    fields.pop();
    hidden += 1;
  }
  if (hidden > 0) embed.description += `\n… dan ${hidden} item lainnya (lihat di website).`;
  return { embeds: [embed] };
}

export type ProgressSummary = {
  unit: "hari" | "minggu";
  period: { startDate: string; endDate: string } | null;
  done: number;
  missed: number;
  /** Hari/minggu yang sudah berjalan (s/d hari ini) tetapi belum dicatat. */
  unlogged: number;
};

/** Rekap satu item. Harian: hari s/d hari ini; mingguan: minggu yang sudah dimulai. */
export function summarizeProgress(item: TrackedItem, today: string): ProgressSummary {
  const done = item.logs.filter((log) => log.progressStatus === "done").length;
  const missed = item.logs.length - done;
  const logged = new Set(item.logs.map((log) => log.logDate));

  if (item.tracking === "weekly") {
    if (!item.startDate) return { unit: "minggu", period: null, done, missed, unlogged: 0 };
    const slots = weeklySlots(item.startDate, item.qty);
    const unlogged = slots.filter((slot) => slot.startDate <= today && !logged.has(slot.startDate)).length;
    const endDate = item.endDate ?? trackedEndDate("weekly", item.startDate, item.qty)!;
    return { unit: "minggu", period: { startDate: item.startDate, endDate }, done, missed, unlogged };
  }

  const period = itemPeriod(item.startDate, item.endDate, item.qty);
  if (!period) return { unit: "hari", period: null, done, missed, unlogged: 0 };
  const last = lastLoggableDate(period.startDate, period.endDate, today);
  const unlogged = last
    ? Math.max(
        0,
        daysBetweenInclusive(period.startDate, last) -
          item.logs.filter((log) => log.logDate >= period.startDate && log.logDate <= last).length,
      )
    : 0;
  return { unit: "hari", period, done, missed, unlogged };
}

function progressField(item: TrackedItem, today: string): APIEmbedField {
  const s = summarizeProgress(item, today);
  const lines = [
    `Periode: ${s.period ? `${formatDateLabel(s.period.startDate)} – ${formatDateLabel(s.period.endDate)}` : "tanggal mulai belum diisi"}`,
    `Target: ${item.qty} ${s.unit} · Status: ${DETAIL_STATUS_META[item.detailStatus].label}`,
    `Dikerjakan: ${s.done} · Terlewat: ${s.missed} · Belum dicatat: ${s.unlogged} ${s.unit} (s/d hari ini)`,
  ];
  return {
    name: truncate(`${item.productName} (${PROGRESS_TRACKING_LABELS[item.tracking]})`, LIMIT.fieldName),
    value: truncate(lines.join("\n"), LIMIT.fieldValue),
  };
}
