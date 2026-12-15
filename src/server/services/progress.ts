import "server-only";
import { and, asc, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { todayJakarta } from "@/lib/format";
import { daysBetweenInclusive, isLoggableDate, itemPeriod, nextDetailStatus } from "@/lib/progress";
import { progressDateSchema, progressLogSchema, type ProgressLogInput } from "@/lib/validation/progress";
import { db, type Tx } from "@/server/db";
import {
  tbCustomer,
  tbOrder,
  tbOrderAccount,
  tbOrderDetail,
  tbProduct,
  tbProgressLog,
} from "@/server/db/schema";
import { ServiceError } from "./errors";

// ------------------------------------------------------------------ baca

const doneCount = sql<number>`(SELECT COUNT(*) FROM tb_progress_log WHERE tb_progress_log.order_detail_id = ${tbOrderDetail.orderDetailId} AND tb_progress_log.progress_status = 'done')`.mapWith(Number);
const missedCount = sql<number>`(SELECT COUNT(*) FROM tb_progress_log WHERE tb_progress_log.order_detail_id = ${tbOrderDetail.orderDetailId} AND tb_progress_log.progress_status = 'missed')`.mapWith(Number);

export type ProgressScope = "active" | "all";
export const PROGRESS_LIST_LIMIT = 200;

/**
 * Daftar item `duration`.
 * - active: order Lunas/Dikerjakan dan item tidak dibatalkan (daftar kerja harian).
 * - all: semua item, terbaru dulu (dibatasi PROGRESS_LIST_LIMIT).
 */
export async function listProgressItems(scope: ProgressScope, today: string = todayJakarta()) {
  const conditions: SQL[] = [eq(tbProduct.serviceType, "duration")];
  if (scope === "active") {
    conditions.push(inArray(tbOrder.orderStatus, ["paid", "in_progress"]), ne(tbOrderDetail.detailStatus, "cancelled"));
  }

  return db
    .select({
      orderDetailId: tbOrderDetail.orderDetailId,
      productName: tbOrderDetail.productName,
      qty: tbOrderDetail.qty,
      startDate: tbOrderDetail.startDate,
      endDate: tbOrderDetail.endDate,
      detailStatus: tbOrderDetail.detailStatus,
      orderId: tbOrder.orderId,
      orderCode: tbOrder.orderCode,
      orderStatus: tbOrder.orderStatus,
      customerName: tbCustomer.customerName,
      accountLabel: tbOrderAccount.accountLabel,
      daysDone: doneCount,
      daysMissed: missedCount,
      todayStatus: sql<
        "done" | "missed" | null
      >`(SELECT tb_progress_log.progress_status FROM tb_progress_log WHERE tb_progress_log.order_detail_id = ${tbOrderDetail.orderDetailId} AND tb_progress_log.log_date = ${today})`,
    })
    .from(tbOrderDetail)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderDetail.orderId))
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .innerJoin(tbOrderAccount, eq(tbOrderAccount.orderAccountId, tbOrderDetail.orderAccountId))
    .where(and(...conditions))
    .orderBy(
      ...(scope === "active"
        ? [sql`${tbOrderDetail.startDate} IS NULL`, asc(tbOrderDetail.endDate), asc(tbOrderDetail.orderDetailId)]
        : [desc(tbOrder.orderDate), desc(tbOrderDetail.orderDetailId)]),
    )
    .limit(PROGRESS_LIST_LIMIT);
}
export type ProgressListItem = Awaited<ReturnType<typeof listProgressItems>>[number];

/** Satu item `duration` beserta info order dan semua log-nya. Null bila bukan item duration. */
export async function getProgressItem(orderDetailId: number) {
  const [item] = await db
    .select({
      orderDetailId: tbOrderDetail.orderDetailId,
      parentDetailId: tbOrderDetail.parentDetailId,
      productName: tbOrderDetail.productName,
      qty: tbOrderDetail.qty,
      startDate: tbOrderDetail.startDate,
      endDate: tbOrderDetail.endDate,
      detailStatus: tbOrderDetail.detailStatus,
      orderId: tbOrder.orderId,
      orderCode: tbOrder.orderCode,
      orderStatus: tbOrder.orderStatus,
      customerName: tbCustomer.customerName,
      accountLabel: tbOrderAccount.accountLabel,
      gameUid: tbOrderAccount.gameUid,
      discordTicketId: tbOrderAccount.discordTicketId,
      ticketClosedAt: tbOrderAccount.ticketClosedAt,
    })
    .from(tbOrderDetail)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderDetail.orderId))
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .innerJoin(tbOrderAccount, eq(tbOrderAccount.orderAccountId, tbOrderDetail.orderAccountId))
    .where(and(eq(tbOrderDetail.orderDetailId, orderDetailId), eq(tbProduct.serviceType, "duration")))
    .limit(1);
  if (!item) return null;

  const logs = await db
    .select({
      logDate: tbProgressLog.logDate,
      progressStatus: tbProgressLog.progressStatus,
      notes: tbProgressLog.notes,
    })
    .from(tbProgressLog)
    .where(eq(tbProgressLog.orderDetailId, orderDetailId))
    .orderBy(asc(tbProgressLog.logDate));

  return { ...item, logs };
}
export type ProgressItem = NonNullable<Awaited<ReturnType<typeof getProgressItem>>>;

// ------------------------------------------------------------------ ubah

/** Kunci order + item, lalu cek syarat pencatatan. Mengembalikan data item yang dibutuhkan. */
async function lockLoggableItem(tx: Tx, orderDetailId: number, logDate: string, today: string) {
  const [ref] = await tx
    .select({ orderId: tbOrderDetail.orderId })
    .from(tbOrderDetail)
    .where(eq(tbOrderDetail.orderDetailId, orderDetailId))
    .limit(1);
  if (!ref) throw new ServiceError("Item tidak ditemukan.");

  // Urutan lock sama dengan service order: order dulu, baru item.
  const [order] = await tx
    .select({ orderStatus: tbOrder.orderStatus })
    .from(tbOrder)
    .where(eq(tbOrder.orderId, ref.orderId))
    .for("update");
  const [item] = await tx
    .select({
      detailStatus: tbOrderDetail.detailStatus,
      startDate: tbOrderDetail.startDate,
      endDate: tbOrderDetail.endDate,
      qty: tbOrderDetail.qty,
      serviceType: tbProduct.serviceType,
    })
    .from(tbOrderDetail)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .where(eq(tbOrderDetail.orderDetailId, orderDetailId))
    .for("update");
  if (!order || !item) throw new ServiceError("Item tidak ditemukan.");

  if (item.serviceType !== "duration") throw new ServiceError("Log progres hanya untuk produk per hari.");
  if (order.orderStatus !== "in_progress") {
    throw new ServiceError("Log progres hanya bisa diisi saat order berstatus Dikerjakan.");
  }
  if (item.detailStatus === "cancelled") throw new ServiceError("Item sudah dibatalkan.");
  const period = itemPeriod(item.startDate, item.endDate, item.qty);
  if (!period) throw new ServiceError("Isi tanggal mulai item terlebih dahulu.");
  if (!isLoggableDate(logDate, period.startDate, period.endDate, today)) {
    throw new ServiceError(
      logDate > today
        ? "Tanggal yang akan datang belum bisa dicatat."
        : "Tanggal di luar periode item.",
    );
  }
  return { detailStatus: item.detailStatus, orderId: ref.orderId, ...period };
}

/** Samakan status item dengan jumlah hari yang sudah dicatat. */
async function syncDetailStatus(
  tx: Tx,
  orderDetailId: number,
  item: { detailStatus: (typeof tbOrderDetail.$inferSelect)["detailStatus"]; startDate: string; endDate: string },
) {
  const [row] = await tx
    .select({ value: sql<number>`COUNT(*)`.mapWith(Number) })
    .from(tbProgressLog)
    .where(
      and(
        eq(tbProgressLog.orderDetailId, orderDetailId),
        sql`${tbProgressLog.logDate} BETWEEN ${item.startDate} AND ${item.endDate}`,
      ),
    );
  const next = nextDetailStatus(item.detailStatus, row?.value ?? 0, daysBetweenInclusive(item.startDate, item.endDate));
  if (next !== item.detailStatus) {
    await tx.update(tbOrderDetail).set({ detailStatus: next }).where(eq(tbOrderDetail.orderDetailId, orderDetailId));
  }
  return next;
}

/** Simpan (buat/ganti) log satu tanggal. Mengembalikan orderId dan status item terbaru. */
export async function saveProgressLog(orderDetailId: number, input: ProgressLogInput, today: string = todayJakarta()) {
  const values = progressLogSchema.parse(input);
  return db.transaction(async (tx) => {
    const item = await lockLoggableItem(tx, orderDetailId, values.logDate, today);
    await tx
      .insert(tbProgressLog)
      .values({ orderDetailId, logDate: values.logDate, progressStatus: values.progressStatus, notes: values.notes })
      .onDuplicateKeyUpdate({ set: { progressStatus: values.progressStatus, notes: values.notes } });
    const detailStatus = await syncDetailStatus(tx, orderDetailId, item);
    return { orderId: item.orderId, detailStatus };
  });
}

/** Hapus log satu tanggal (mis. salah input). */
export async function deleteProgressLog(orderDetailId: number, logDate: string, today: string = todayJakarta()) {
  const date = progressDateSchema.parse(logDate);
  return db.transaction(async (tx) => {
    const item = await lockLoggableItem(tx, orderDetailId, date, today);
    const [result] = await tx
      .delete(tbProgressLog)
      .where(and(eq(tbProgressLog.orderDetailId, orderDetailId), eq(tbProgressLog.logDate, date)));
    if (result.affectedRows === 0) throw new ServiceError("Log tanggal tersebut tidak ada.");
    const detailStatus = await syncDetailStatus(tx, orderDetailId, item);
    return { orderId: item.orderId, detailStatus };
  });
}

/** Jumlah log progres sebuah item (dipakai untuk mengunci perubahan tanggal mulai). */
export async function countProgressLogs(tx: Tx, orderDetailId: number) {
  const [row] = await tx
    .select({ value: sql<number>`COUNT(*)`.mapWith(Number) })
    .from(tbProgressLog)
    .where(eq(tbProgressLog.orderDetailId, orderDetailId));
  return row?.value ?? 0;
}
