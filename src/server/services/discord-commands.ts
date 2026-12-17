import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { CatalogProduct } from "@/lib/catalog";
import { db } from "@/server/db";
import {
  tbCategory,
  tbGame,
  tbOrder,
  tbOrderAccount,
  tbOrderDetail,
  tbPayment,
  tbProduct,
  tbProgressLog,
} from "@/server/db/schema";
import { getCatalog } from "./pricelist";

/**
 * Data untuk slash command Discord. Hanya kolom yang aman ditampilkan ke pelanggan:
 * tanpa catatan, kontak, UID game, bukti bayar, atau id tiket.
 */

// ------------------------------------------------------------------ /cek-pesanan

export async function findOrderForDiscord(orderCode: string) {
  const [order] = await db
    .select({
      orderId: tbOrder.orderId,
      orderCode: tbOrder.orderCode,
      orderStatus: tbOrder.orderStatus,
      orderDate: tbOrder.orderDate,
      estimatedCompletion: tbOrder.estimatedCompletion,
      totalPrice: tbOrder.totalPrice,
      discordUserId: tbOrder.discordUserId,
      gameName: tbGame.gameName,
      paymentMethod: tbPayment.paymentMethod,
      paymentDate: tbPayment.paymentDate,
    })
    .from(tbOrder)
    .innerJoin(tbGame, eq(tbGame.gameId, tbOrder.gameId))
    .leftJoin(tbPayment, eq(tbPayment.orderId, tbOrder.orderId))
    .where(eq(tbOrder.orderCode, orderCode))
    .limit(1);
  if (!order) return null;

  const [accounts, details] = await Promise.all([
    db
      .select({ orderAccountId: tbOrderAccount.orderAccountId, accountLabel: tbOrderAccount.accountLabel })
      .from(tbOrderAccount)
      .where(eq(tbOrderAccount.orderId, order.orderId))
      .orderBy(asc(tbOrderAccount.orderAccountId)),
    db
      .select({
        orderDetailId: tbOrderDetail.orderDetailId,
        parentDetailId: tbOrderDetail.parentDetailId,
        orderAccountId: tbOrderDetail.orderAccountId,
        productName: tbOrderDetail.productName,
        qty: tbOrderDetail.qty,
        unit: tbProduct.unit,
        progressTracking: tbProduct.progressTracking,
        detailStatus: tbOrderDetail.detailStatus,
      })
      .from(tbOrderDetail)
      .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
      .where(eq(tbOrderDetail.orderId, order.orderId))
      .orderBy(asc(tbOrderDetail.orderDetailId)),
  ]);
  return { ...order, accounts, details };
}
export type DiscordOrder = NonNullable<Awaited<ReturnType<typeof findOrderForDiscord>>>;

// ------------------------------------------------------------------ /progres

/** Akun pesanan yang tiketnya adalah channel ini. */
export async function findTicketAccount(channelId: string) {
  const [row] = await db
    .select({
      orderAccountId: tbOrderAccount.orderAccountId,
      accountLabel: tbOrderAccount.accountLabel,
      orderId: tbOrder.orderId,
      orderCode: tbOrder.orderCode,
      orderStatus: tbOrder.orderStatus,
      discordUserId: tbOrder.discordUserId,
    })
    .from(tbOrderAccount)
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderAccount.orderId))
    .where(eq(tbOrderAccount.discordTicketId, channelId))
    .limit(1);
  return row ?? null;
}
export type TicketAccount = NonNullable<Awaited<ReturnType<typeof findTicketAccount>>>;

/** Item harian/mingguan satu akun (termasuk isi paket) beserta tanggal & status log-nya. */
export async function listTrackedItems(orderAccountId: number) {
  const items = await db
    .select({
      orderDetailId: tbOrderDetail.orderDetailId,
      productName: tbOrderDetail.productName,
      tracking: tbProduct.progressTracking,
      qty: tbOrderDetail.qty,
      startDate: tbOrderDetail.startDate,
      endDate: tbOrderDetail.endDate,
      detailStatus: tbOrderDetail.detailStatus,
    })
    .from(tbOrderDetail)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .where(
      and(
        eq(tbOrderDetail.orderAccountId, orderAccountId),
        inArray(tbProduct.progressTracking, ["daily", "weekly"]),
      ),
    )
    .orderBy(asc(tbOrderDetail.orderDetailId));
  if (items.length === 0) return [];

  const logs = await db
    .select({
      orderDetailId: tbProgressLog.orderDetailId,
      logDate: tbProgressLog.logDate,
      progressStatus: tbProgressLog.progressStatus,
    })
    .from(tbProgressLog)
    .where(
      inArray(
        tbProgressLog.orderDetailId,
        items.map((item) => item.orderDetailId),
      ),
    );
  return items.map((item) => ({
    ...item,
    logs: logs.filter((log) => log.orderDetailId === item.orderDetailId),
  }));
}
export type TrackedItem = Awaited<ReturnType<typeof listTrackedItems>>[number];

// ------------------------------------------------------------------ /pricelist

/** Kategori induk aktif (tidak diarsip) dari game aktif, untuk autocomplete. */
export async function listPricelistCategories() {
  return db
    .select({
      categoryId: tbCategory.categoryId,
      categoryName: tbCategory.categoryName,
      gameId: tbGame.gameId,
      gameName: tbGame.gameName,
    })
    .from(tbCategory)
    .innerJoin(tbGame, eq(tbGame.gameId, tbCategory.gameId))
    .where(
      and(
        isNull(tbCategory.parentId),
        eq(tbCategory.isActive, 1),
        isNull(tbCategory.archivedAt),
        eq(tbGame.isActive, 1),
      ),
    )
    .orderBy(asc(tbGame.gameName), asc(tbCategory.sortOrder), asc(tbCategory.categoryName));
}
export type PricelistCategory = Awaited<ReturnType<typeof listPricelistCategories>>[number];

/** Produk aktif (view_active_pricelist) di bawah satu kategori induk. Null bila kategori tidak tersedia. */
export async function getPricelistForCategory(
  categoryId: number,
): Promise<{ category: PricelistCategory; products: CatalogProduct[] } | null> {
  const category = (await listPricelistCategories()).find((c) => c.categoryId === categoryId);
  if (!category) return null;
  const products = (await getCatalog(category.gameId)).filter((p) => p.topCategory === category.categoryName);
  return { category, products };
}
