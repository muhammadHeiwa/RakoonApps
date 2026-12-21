import "server-only";
/**
 * Notifikasi self order baru ke channel admin Discord (DISCORD_ORDER_NOTIFY_CHANNEL_ID).
 * Dijalankan setelah respons ke pelanggan terkirim (`after`), jadi gagal kirim tidak membatalkan order.
 * Kosongkan env untuk mematikan. Log hanya satu baris JSON tanpa data pelanggan.
 */
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { formatDateTimeLabel } from "@/lib/format";
import { db } from "@/server/db";
import { tbCustomer, tbGame, tbOrder, tbOrderDetail } from "@/server/db/schema";
import { isDiscordConfigured } from "./client";
import { adminOrderUrl, buildNewOrderNotification } from "./messages";
import { sendTicketMessage } from "./tickets";

const channelIdSchema = z.string().trim().regex(/^\d{17,20}$/);

/** Channel tujuan notifikasi; null bila env kosong / tidak valid (fitur mati). */
export function orderNotifyChannelId(env: Record<string, string | undefined> = process.env): string | null {
  const parsed = channelIdSchema.safeParse(env.DISCORD_ORDER_NOTIFY_CHANNEL_ID ?? "");
  return parsed.success ? parsed.data : null;
}

type NotifyLog = { event: "self_order_notify"; orderId: number; result: "sent" | "skipped" | "error"; error?: string };
const log = (entry: NotifyLog) => console.info(JSON.stringify(entry));

/** Kirim notifikasi pesanan baru. Tidak pernah melempar error. */
export async function notifyNewSelfOrder(orderId: number): Promise<void> {
  const channelId = orderNotifyChannelId();
  if (!channelId || !isDiscordConfigured()) {
    log({ event: "self_order_notify", orderId, result: "skipped" });
    return;
  }
  try {
    const [order] = await db
      .select({
        orderCode: tbOrder.orderCode,
        orderDate: tbOrder.orderDate,
        totalPrice: tbOrder.totalPrice,
        discordUsername: tbOrder.discordUsername,
        customerName: tbCustomer.customerName,
        gameName: tbGame.gameName,
      })
      .from(tbOrder)
      .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
      .innerJoin(tbGame, eq(tbGame.gameId, tbOrder.gameId))
      .where(eq(tbOrder.orderId, orderId))
      .limit(1);
    if (!order) throw new Error("OrderNotFound");

    const items = await db
      .select({ productName: tbOrderDetail.productName, qty: tbOrderDetail.qty })
      .from(tbOrderDetail)
      .where(and(eq(tbOrderDetail.orderId, orderId), isNull(tbOrderDetail.parentDetailId)))
      .orderBy(asc(tbOrderDetail.orderDetailId));

    await sendTicketMessage(
      channelId,
      buildNewOrderNotification({
        orderCode: order.orderCode,
        customerName: order.customerName,
        discordUsername: order.discordUsername,
        gameName: order.gameName,
        totalPrice: order.totalPrice,
        orderDateLabel: formatDateTimeLabel(order.orderDate),
        items,
        adminUrl: adminOrderUrl(process.env.DOMAIN_URL, orderId),
      }),
    );
    log({ event: "self_order_notify", orderId, result: "sent" });
  } catch (err) {
    // Hanya jenis/pesan error yang aman (ServiceError Discord tidak berisi token atau data pelanggan).
    log({ event: "self_order_notify", orderId, result: "error", error: err instanceof Error ? `${err.name}: ${err.message}` : "UnknownError" });
  }
}
