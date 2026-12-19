import "server-only";
import { and, asc, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import type { ProgressTracking } from "@/lib/constants";
import { formatDateTimeData, todayJakarta } from "@/lib/format";
import {
  daysBetweenInclusive,
  isLoggableDate,
  isLoggableWeek,
  itemPeriod,
  nextDetailStatus,
  nextWeeklyDetailStatus,
  trackedEndDate,
} from "@/lib/progress";
import { progressDateSchema, progressLogSchema, type ProgressLogInput } from "@/lib/validation/progress";
import { db, type Tx } from "@/server/db";
import {
  tbAdmin,
  tbCustomer,
  tbOrder,
  tbOrderAccount,
  tbOrderDetail,
  tbProduct,
  tbProgressLog,
} from "@/server/db/schema";
import { ServiceError } from "./errors";

/** Item dicatat progresnya bila produknya harian atau mingguan (tb_product.progress_tracking). */
const TRACKED: ProgressTracking[] = ["daily", "weekly"];

// ------------------------------------------------------------------ baca

const doneCount = sql<number>`(SELECT COUNT(*) FROM tb_progress_log WHERE tb_progress_log.order_detail_id = ${tbOrderDetail.orderDetailId} AND tb_progress_log.progress_status = 'done')`.mapWith(Number);
const missedCount = sql<number>`(SELECT COUNT(*) FROM tb_progress_log WHERE tb_progress_log.order_detail_id = ${tbOrderDetail.orderDetailId} AND tb_progress_log.progress_status = 'missed')`.mapWith(Number);

/**
 * Status slot yang sedang berjalan: harian = log hari ini; mingguan = log minggu yang memuat hari ini
 * (log_date = start_date + 7 x floor(selisih hari / 7)).
 */
const currentSlotStatus = (today: string) =>
  sql<"done" | "missed" | null>`(SELECT tb_progress_log.progress_status FROM tb_progress_log WHERE tb_progress_log.order_detail_id = ${tbOrderDetail.orderDetailId} AND tb_progress_log.log_date = CASE WHEN ${tbProduct.progressTracking} = 'weekly' THEN DATE_ADD(${tbOrderDetail.startDate}, INTERVAL FLOOR(DATEDIFF(${today}, ${tbOrderDetail.startDate}) / 7) * 7 DAY) ELSE ${today} END)`;

export type ProgressScope = "active" | "all";
export const PROGRESS_LIST_LIMIT = 200;

/**
 * Daftar item yang dilacak (harian & mingguan).
 * - active: order Lunas/Dikerjakan dan item tidak dibatalkan (daftar kerja).
 * - all: semua item, terbaru dulu (dibatasi PROGRESS_LIST_LIMIT).
 */
export async function listProgressItems(scope: ProgressScope, today: string = todayJakarta()) {
  const conditions: SQL[] = [inArray(tbProduct.progressTracking, TRACKED)];
  if (scope === "active") {
    conditions.push(inArray(tbOrder.orderStatus, ["paid", "in_progress"]), ne(tbOrderDetail.detailStatus, "cancelled"));
  }

  return db
    .select({
      orderDetailId: tbOrderDetail.orderDetailId,
      productName: tbOrderDetail.productName,
      progressTracking: tbProduct.progressTracking,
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
      /** Status slot berjalan: hari ini (harian) atau minggu ini (mingguan). */
      todayStatus: currentSlotStatus(today),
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

/** Satu item yang dilacak beserta info order dan semua log-nya. Null bila item tidak dilacak. */
export async function getProgressItem(orderDetailId: number) {
  const [item] = await db
    .select({
      orderDetailId: tbOrderDetail.orderDetailId,
      parentDetailId: tbOrderDetail.parentDetailId,
      productName: tbOrderDetail.productName,
      progressTracking: tbProduct.progressTracking,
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
    .where(and(eq(tbOrderDetail.orderDetailId, orderDetailId), inArray(tbProduct.progressTracking, TRACKED)))
    .limit(1);
  if (!item) return null;

  const logs = await db
    .select({
      logDate: tbProgressLog.logDate,
      progressStatus: tbProgressLog.progressStatus,
      notes: tbProgressLog.notes,
      confirmedByName: tbAdmin.adminName,
      confirmedAt: tbProgressLog.confirmedAt,
    })
    .from(tbProgressLog)
    .leftJoin(tbAdmin, eq(tbAdmin.adminId, tbProgressLog.confirmedBy))
    .where(eq(tbProgressLog.orderDetailId, orderDetailId))
    .orderBy(asc(tbProgressLog.logDate));

  return { ...item, logs };
}
export type ProgressItem = NonNullable<Awaited<ReturnType<typeof getProgressItem>>>;
export type ProgressLogRow = ProgressItem["logs"][number];

/**
 * Progres item harian/mingguan satu order untuk Cek pesanan (dipanggil setelah kode + UID cocok).
 * Catatan log dan nama admin TIDAK diambil: keduanya untuk internal.
 */
export async function getPublicProgress(orderId: number) {
  const items = await db
    .select({
      orderDetailId: tbOrderDetail.orderDetailId,
      accountLabel: tbOrderAccount.accountLabel,
      productName: tbOrderDetail.productName,
      progressTracking: tbProduct.progressTracking,
      qty: tbOrderDetail.qty,
      startDate: tbOrderDetail.startDate,
      endDate: tbOrderDetail.endDate,
      detailStatus: tbOrderDetail.detailStatus,
    })
    .from(tbOrderDetail)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .innerJoin(tbOrderAccount, eq(tbOrderAccount.orderAccountId, tbOrderDetail.orderAccountId))
    .where(
      and(
        eq(tbOrderDetail.orderId, orderId),
        inArray(tbProduct.progressTracking, TRACKED),
        ne(tbOrderDetail.detailStatus, "cancelled"),
      ),
    )
    .orderBy(asc(tbOrderAccount.orderAccountId), asc(tbOrderDetail.orderDetailId));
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
    )
    .orderBy(asc(tbProgressLog.logDate));
  return items.map((item) => ({
    ...item,
    logs: logs
      .filter((log) => log.orderDetailId === item.orderDetailId)
      .map(({ logDate, progressStatus }) => ({ logDate, progressStatus })),
  }));
}
export type PublicProgressItem = Awaited<ReturnType<typeof getPublicProgress>>[number];

// ------------------------------------------------------------------ ubah

type LockedItem = {
  orderId: number;
  detailStatus: (typeof tbOrderDetail.$inferSelect)["detailStatus"];
  tracking: ProgressTracking;
  qty: number;
  startDate: string;
  endDate: string;
};

/** Kunci order + item, lalu cek syarat pencatatan. Mengembalikan data item yang dibutuhkan. */
async function lockLoggableItem(tx: Tx, orderDetailId: number, logDate: string, today: string): Promise<LockedItem> {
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
      tracking: tbProduct.progressTracking,
    })
    .from(tbOrderDetail)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .where(eq(tbOrderDetail.orderDetailId, orderDetailId))
    .for("update");
  if (!order || !item) throw new ServiceError("Item tidak ditemukan.");

  if (item.tracking === "none") throw new ServiceError("Log progres hanya untuk produk harian atau mingguan.");
  if (order.orderStatus !== "in_progress") {
    throw new ServiceError("Log progres hanya bisa diisi saat order berstatus Dikerjakan.");
  }
  if (item.detailStatus === "cancelled") throw new ServiceError("Item sudah dibatalkan.");
  if (!item.startDate) throw new ServiceError("Isi tanggal mulai item terlebih dahulu.");

  const startDate = item.startDate;
  const endDate = item.endDate ?? trackedEndDate(item.tracking, startDate, item.qty)!;
  const base = { orderId: ref.orderId, detailStatus: item.detailStatus, tracking: item.tracking, qty: item.qty, startDate, endDate };

  if (item.tracking === "weekly") {
    if (!isLoggableWeek(logDate, startDate, item.qty, today)) {
      throw new ServiceError(
        logDate > today && isLoggableWeek(logDate, startDate, item.qty, logDate)
          ? "Minggu yang akan datang belum bisa dicatat."
          : "Tanggal bukan awal minggu item ini.",
      );
    }
    return base;
  }

  const period = itemPeriod(startDate, item.endDate, item.qty)!;
  if (!isLoggableDate(logDate, period.startDate, period.endDate, today)) {
    throw new ServiceError(logDate > today ? "Tanggal yang akan datang belum bisa dicatat." : "Tanggal di luar periode item.");
  }
  return { ...base, endDate: period.endDate };
}

/** Samakan status item dengan log: harian = semua hari tercatat; mingguan = semua minggu `done`. */
async function syncDetailStatus(tx: Tx, orderDetailId: number, item: LockedItem) {
  const [row] = await tx
    .select({
      logged: sql<number>`COUNT(*)`.mapWith(Number),
      done: sql<number>`COALESCE(SUM(${tbProgressLog.progressStatus} = 'done'), 0)`.mapWith(Number),
    })
    .from(tbProgressLog)
    .where(
      and(
        eq(tbProgressLog.orderDetailId, orderDetailId),
        sql`${tbProgressLog.logDate} BETWEEN ${item.startDate} AND ${item.endDate}`,
      ),
    );
  const logged = row?.logged ?? 0;
  const next =
    item.tracking === "weekly"
      ? nextWeeklyDetailStatus(item.detailStatus, row?.done ?? 0, logged, item.qty)
      : nextDetailStatus(item.detailStatus, logged, daysBetweenInclusive(item.startDate, item.endDate));
  if (next !== item.detailStatus) {
    await tx.update(tbOrderDetail).set({ detailStatus: next }).where(eq(tbOrderDetail.orderDetailId, orderDetailId));
  }
  return next;
}

/**
 * Simpan (buat/ganti) log satu hari (harian) atau satu minggu (mingguan; `logDate` = awal minggu).
 * Admin pencatat dan waktunya disimpan di confirmed_by / confirmed_at.
 * Mengembalikan orderId dan status item terbaru.
 */
export async function saveProgressLog(
  orderDetailId: number,
  input: ProgressLogInput,
  adminId: number,
  today: string = todayJakarta(),
) {
  const values = progressLogSchema.parse(input);
  const audit = { confirmedBy: adminId, confirmedAt: formatDateTimeData(new Date()) };
  return db.transaction(async (tx) => {
    const item = await lockLoggableItem(tx, orderDetailId, values.logDate, today);
    await tx
      .insert(tbProgressLog)
      .values({ orderDetailId, logDate: values.logDate, progressStatus: values.progressStatus, notes: values.notes, ...audit })
      .onDuplicateKeyUpdate({ set: { progressStatus: values.progressStatus, notes: values.notes, ...audit } });
    const detailStatus = await syncDetailStatus(tx, orderDetailId, item);
    return { orderId: item.orderId, detailStatus, tracking: item.tracking };
  });
}

/** Hapus log satu tanggal / minggu (mis. salah input). */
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
