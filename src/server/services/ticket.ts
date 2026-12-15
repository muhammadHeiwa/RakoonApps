import "server-only";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { isFinalStatus } from "@/lib/status";
import {
  broadcastSchema,
  openTicketSchema,
  ticketMessageSchema,
  type BroadcastInput,
  type OpenTicketInput,
  type TicketMessageInput,
} from "@/lib/validation/ticket";
import { db, type Tx } from "@/server/db";
import { tbCustomer, tbGame, tbOrder, tbOrderAccount, tbOrderDetail } from "@/server/db/schema";
import { buildUpdateMessage, buildWelcomeMessage, orderCheckUrl } from "@/server/discord/messages";
import { createTicketChannel, deleteTicketChannel, sendTicketMessage, ticketChannelName } from "@/server/discord/tickets";
import { ServiceError } from "./errors";

/**
 * Tiket Discord per akun pesanan (lihat .claude/rules/discord.md).
 * Yang disimpan hanya channel id (`discord_ticket_id`) dan waktu tutup (`ticket_closed_at`).
 * Isi pesan tidak pernah disimpan atau di-log.
 */

/** Link halaman cek pesanan dari env DOMAIN_URL (null bila belum diisi). */
const checkUrl = () => orderCheckUrl(process.env.DOMAIN_URL);

async function lockAccount(tx: Tx, orderAccountId: number) {
  const [ref] = await tx
    .select({ orderId: tbOrderAccount.orderId })
    .from(tbOrderAccount)
    .where(eq(tbOrderAccount.orderAccountId, orderAccountId))
    .limit(1);
  if (!ref) throw new ServiceError("Akun pesanan tidak ditemukan.");

  // Urutan lock sama dengan service order: order dulu, baru akun.
  const [order] = await tx
    .select({
      orderStatus: tbOrder.orderStatus,
      orderCode: tbOrder.orderCode,
      gameName: tbGame.gameName,
      discordId: tbCustomer.discordId,
    })
    .from(tbOrder)
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .innerJoin(tbGame, eq(tbGame.gameId, tbOrder.gameId))
    .where(eq(tbOrder.orderId, ref.orderId))
    .for("update");
  const [account] = await tx
    .select({
      accountLabel: tbOrderAccount.accountLabel,
      discordTicketId: tbOrderAccount.discordTicketId,
      ticketClosedAt: tbOrderAccount.ticketClosedAt,
    })
    .from(tbOrderAccount)
    .where(eq(tbOrderAccount.orderAccountId, orderAccountId))
    .for("update");
  if (!order || !account) throw new ServiceError("Akun pesanan tidak ditemukan.");
  return { ...order, ...account, orderId: ref.orderId };
}

const isOpen = (account: { discordTicketId: string | null; ticketClosedAt: string | null }) =>
  account.discordTicketId !== null && account.ticketClosedAt === null;

export type TicketResult = { orderId: number; warning?: string };

/**
 * Buat channel tiket untuk satu akun, lalu langsung kirim pesan sambutan yang men-tag pelanggan:
 * kode order + langkah cek status di website. Pesan tambahan admin (opsional) ikut di pesan itu.
 */
export async function openTicket(orderAccountId: number, input: OpenTicketInput): Promise<TicketResult> {
  const { message } = openTicketSchema.parse(input);

  const opened = await db.transaction(async (tx) => {
    const account = await lockAccount(tx, orderAccountId);
    if (isFinalStatus(account.orderStatus)) throw new ServiceError("Order sudah selesai/dibatalkan.");
    if (isOpen(account)) throw new ServiceError("Akun ini sudah punya tiket yang terbuka.");
    if (!account.discordId) {
      throw new ServiceError("Discord ID pelanggan belum diisi. Tiket butuh Discord ID agar pelanggan bisa melihat channel.");
    }

    const channelId = await createTicketChannel({
      name: ticketChannelName(account.orderCode, account.accountLabel),
      topic: `Order ${account.orderCode} - ${account.accountLabel}`,
      customerDiscordId: account.discordId,
    });
    try {
      await tx
        .update(tbOrderAccount)
        .set({ discordTicketId: channelId, ticketClosedAt: null })
        .where(eq(tbOrderAccount.orderAccountId, orderAccountId));
    } catch (err) {
      // Jangan tinggalkan channel yatim bila DB gagal.
      await deleteTicketChannel(channelId).catch(() => undefined);
      throw err;
    }
    return { ...account, channelId, discordId: account.discordId };
  });

  try {
    await sendTicketMessage(
      opened.channelId,
      buildWelcomeMessage({
        orderCode: opened.orderCode,
        accountLabel: opened.accountLabel,
        gameName: opened.gameName,
        customerDiscordId: opened.discordId,
        checkUrl: checkUrl(),
        note: message || null,
      }),
    );
    return { orderId: opened.orderId };
  } catch (err) {
    return { orderId: opened.orderId, warning: `Tiket dibuat, tetapi pesan sambutan gagal dikirim: ${(err as Error).message}` };
  }
}

/** Tutup tiket: hapus channel, lalu isi ticket_closed_at. */
export async function closeTicket(orderAccountId: number): Promise<TicketResult> {
  return db.transaction(async (tx) => {
    const account = await lockAccount(tx, orderAccountId);
    if (!isOpen(account)) throw new ServiceError("Akun ini tidak punya tiket yang terbuka.");
    const result = await deleteTicketChannel(account.discordTicketId!);
    await tx
      .update(tbOrderAccount)
      .set({ ticketClosedAt: sql`NOW()` })
      .where(eq(tbOrderAccount.orderAccountId, orderAccountId));
    return {
      orderId: account.orderId,
      warning: result === "already_gone" ? "Channel sudah tidak ada di Discord; tiket ditandai tertutup." : undefined,
    };
  });
}

export type BroadcastResult = { orderId: number; sent: string[]; failed: { accountLabel: string; error: string }[] };

/** Kirim pesan tulisan admin ke tiket terbuka dari akun-akun terpilih di satu order. */
export async function broadcastToTickets(orderId: number, input: BroadcastInput): Promise<BroadcastResult> {
  const { message, mention, orderAccountIds } = broadcastSchema.parse(input);
  const rows = await db
    .select({
      orderAccountId: tbOrderAccount.orderAccountId,
      accountLabel: tbOrderAccount.accountLabel,
      discordTicketId: tbOrderAccount.discordTicketId,
      orderCode: tbOrder.orderCode,
      discordId: tbCustomer.discordId,
    })
    .from(tbOrderAccount)
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderAccount.orderId))
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .where(
      and(
        eq(tbOrderAccount.orderId, orderId),
        inArray(tbOrderAccount.orderAccountId, orderAccountIds),
        isNotNull(tbOrderAccount.discordTicketId),
        isNull(tbOrderAccount.ticketClosedAt),
      ),
    );
  if (rows.length === 0) throw new ServiceError("Tidak ada tiket terbuka yang dipilih.");

  const result: BroadcastResult = { orderId, sent: [], failed: [] };
  // Berurutan: antrean rate limit per channel ditangani @discordjs/rest.
  for (const row of rows) {
    try {
      await sendTicketMessage(
        row.discordTicketId!,
        buildUpdateMessage({
          orderCode: row.orderCode,
          accountLabel: row.accountLabel,
          message,
          mentionUserId: mention ? row.discordId : null,
          checkUrl: checkUrl(),
        }),
      );
      result.sent.push(row.accountLabel);
    } catch (err) {
      result.failed.push({ accountLabel: row.accountLabel, error: (err as Error).message });
    }
  }
  return result;
}

/** Kirim pesan ke tiket akun dari sebuah item (dipakai form log progres). */
export async function sendToItemTicket(orderDetailId: number, input: TicketMessageInput) {
  const { message, mention } = ticketMessageSchema.parse(input);
  const [row] = await db
    .select({
      discordTicketId: tbOrderAccount.discordTicketId,
      ticketClosedAt: tbOrderAccount.ticketClosedAt,
      accountLabel: tbOrderAccount.accountLabel,
      orderCode: tbOrder.orderCode,
      discordId: tbCustomer.discordId,
    })
    .from(tbOrderDetail)
    .innerJoin(tbOrderAccount, eq(tbOrderAccount.orderAccountId, tbOrderDetail.orderAccountId))
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderDetail.orderId))
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .where(eq(tbOrderDetail.orderDetailId, orderDetailId))
    .limit(1);
  if (!row || !isOpen(row)) throw new ServiceError("Akun item ini tidak punya tiket Discord yang terbuka.");
  await sendTicketMessage(
    row.discordTicketId!,
    buildUpdateMessage({
      orderCode: row.orderCode,
      accountLabel: row.accountLabel,
      message,
      mentionUserId: mention ? row.discordId : null,
      checkUrl: checkUrl(),
    }),
  );
}
