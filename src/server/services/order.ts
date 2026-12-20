import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, like, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { formatDateTimeData } from "@/lib/format";
import { trackedEndDate } from "@/lib/progress";
import { MAX_OPEN_SELF_ORDERS } from "@/lib/self-order";
import { toCents } from "@/lib/simulator";
import { canTransition, isFinalStatus, type DetailStatus, type OrderStatus } from "@/lib/status";
import {
  accountSchema,
  addOrderItemSchema,
  createOrderSchema,
  detailStatusSchema,
  orderInfoSchema,
  orderStatusSchema,
  selfOrderSchema,
  type AccountInput,
  type AddOrderItemInput,
  type CreateOrderInput,
  type OrderInfoInput,
  type SelfOrderInput,
} from "@/lib/validation/order";
import { db, type Tx } from "@/server/db";
import {
  tbAdmin,
  tbCategory,
  tbCustomer,
  tbGame,
  tbOrder,
  tbOrderAccount,
  tbOrderDetail,
  tbPackageItem,
  tbPayment,
  tbPaymentSubmission,
  tbProduct,
  viewActivePricelist,
} from "@/server/db/schema";
import { getOrCreateCustomer } from "./customer";
import { ER_DUP_ENTRY, mysqlErrno, ServiceError, toServiceError } from "./errors";
import { generateOrderCode } from "./order-code";
import { closePendingSubmissions, listSubmissions } from "./payment-submission";
import { countProgressLogs } from "./progress";
import {
  ItemRuleError,
  planOrderItem,
  type ItemRequest,
  type OrderableProduct,
  type PackageContent,
} from "./order-items";

// ------------------------------------------------------------------ produk yang bisa dipesan
// Daftar produk untuk dipilih admin: getCatalog() di ./pricelist (sumber sama: view_active_pricelist).

async function loadProductContext(tx: Tx, gameId: number, productIds: number[]) {
  const ids = [...new Set(productIds)];
  const products = new Map<number, OrderableProduct>();
  if (ids.length === 0) return { products, packageContents: [] as PackageContent[] };

  const rows = await tx
    .select({
      productId: viewActivePricelist.productId,
      productName: viewActivePricelist.productName,
      serviceType: viewActivePricelist.serviceType,
      progressTracking: tbProduct.progressTracking,
      unit: viewActivePricelist.unit,
      price: viewActivePricelist.price,
      isManualPrice: viewActivePricelist.isManualPrice,
      minQty: viewActivePricelist.minQty,
    })
    .from(viewActivePricelist)
    .innerJoin(tbProduct, eq(tbProduct.productId, viewActivePricelist.productId))
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .where(and(eq(tbCategory.gameId, gameId), inArray(viewActivePricelist.productId, ids)));
  for (const row of rows) products.set(row.productId, row);

  const packageIds = rows.filter((r) => r.serviceType === "package").map((r) => r.productId);
  const packageContents =
    packageIds.length === 0
      ? []
      : await tx
          .select({
            packageId: tbPackageItem.packageId,
            itemProductId: tbPackageItem.itemProductId,
            productName: tbProduct.productName,
            serviceType: tbProduct.serviceType,
            progressTracking: tbProduct.progressTracking,
            qty: tbPackageItem.qty,
          })
          .from(tbPackageItem)
          .innerJoin(tbProduct, eq(tbProduct.productId, tbPackageItem.itemProductId))
          .where(inArray(tbPackageItem.packageId, packageIds))
          // Urutan isi paket = urutan saat ditambahkan di master data.
          .orderBy(asc(tbPackageItem.sortOrder), asc(tbProduct.productName));
  return { products, packageContents };
}

/** Sisipkan satu item (dan anak paketnya) ke order. */
async function insertItem(
  tx: Tx,
  orderId: number,
  orderAccountId: number,
  item: ItemRequest,
  context: Awaited<ReturnType<typeof loadProductContext>>,
) {
  let planned;
  try {
    planned = planOrderItem(item, context.products.get(item.productId), context.packageContents);
  } catch (err) {
    if (err instanceof ItemRuleError) throw new ServiceError(err.message);
    throw err;
  }
  const [parent] = await tx.insert(tbOrderDetail).values({ orderId, orderAccountId, ...planned.line });
  if (planned.children.length > 0) {
    await tx.insert(tbOrderDetail).values(
      planned.children.map((child) => ({
        orderId,
        orderAccountId,
        parentDetailId: parent.insertId,
        ...child,
      })),
    );
  }
}

/** total_price = jumlah subtotal semua baris (anak paket bernilai 0). */
async function recalcOrderTotal(tx: Tx, orderId: number) {
  await tx
    .update(tbOrder)
    .set({
      totalPrice: sql`(SELECT COALESCE(SUM(tb_order_detail.subtotal), 0) FROM tb_order_detail WHERE tb_order_detail.order_id = ${orderId})`,
    })
    .where(eq(tbOrder.orderId, orderId));
}

async function lockOrder(tx: Tx, orderId: number) {
  const [order] = await tx.select().from(tbOrder).where(eq(tbOrder.orderId, orderId)).for("update");
  if (!order) throw new ServiceError("Order tidak ditemukan.");
  return order;
}

function assertPending(status: OrderStatus) {
  if (status !== "pending_payment") {
    throw new ServiceError("Item hanya bisa diubah selama order menunggu pembayaran.");
  }
}

function assertNotFinal(status: OrderStatus) {
  if (isFinalStatus(status)) throw new ServiceError("Order sudah selesai/dibatalkan dan tidak bisa diubah.");
}

// ------------------------------------------------------------------ buat order

const isOrderCodeConflict = (err: unknown) => {
  if (mysqlErrno(err) !== ER_DUP_ENTRY) return false;
  const text = JSON.stringify(err, Object.getOwnPropertyNames(err ?? {})) + String((err as Error)?.cause ?? "");
  return text.includes("order_code");
};

/** Syarat tambahan self order, dicek di dalam transaksi yang sama. */
type SelfOrderGuard = { expectedTotalCents: number };

/** `adminId` null = self order dari pelanggan (selalu lewat createSelfOrder). */
export async function createOrder(adminId: number | null, input: CreateOrderInput, guard?: SelfOrderGuard) {
  const data = createOrderSchema.parse(input);

  for (let attempt = 1; ; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const [game] = await tx
          .select({ isActive: tbGame.isActive })
          .from(tbGame)
          .where(eq(tbGame.gameId, data.gameId))
          .limit(1);
        if (!game) throw new ServiceError("Game tidak ditemukan.");
        if (game.isActive !== 1) throw new ServiceError("Game nonaktif.");

        const customerId = await getOrCreateCustomer(tx, input.customer, {
          discordUserId: data.discordUserId,
          discordUsername: data.discordUsername,
          setAsDefault: data.setDiscordAsDefault,
        });
        if (guard) {
          // Baris pelanggan dikunci supaya batas ini tidak bisa dilewati dengan request bersamaan.
          await tx.select({ id: tbCustomer.customerId }).from(tbCustomer).where(eq(tbCustomer.customerId, customerId)).for("update");
          // FOR UPDATE membaca data terbaru; SELECT biasa memakai snapshot awal transaksi.
          const open = await tx
            .select({ id: tbOrder.orderId })
            .from(tbOrder)
            .where(and(eq(tbOrder.customerId, customerId), isNull(tbOrder.adminId), eq(tbOrder.orderStatus, "pending_payment")))
            .for("update");
          if (open.length >= MAX_OPEN_SELF_ORDERS) {
            throw new ServiceError("Masih ada pesanan dengan UID ini yang belum dibayar. Selesaikan dulu atau hubungi admin.");
          }
        }
        const now = new Date();
        const orderCode = await generateOrderCode(tx, now);
        const [orderResult] = await tx.insert(tbOrder).values({
          orderCode,
          customerId,
          discordUserId: data.discordUserId,
          discordUsername: data.discordUsername,
          adminId,
          gameId: data.gameId,
          orderDate: formatDateTimeData(now),
          estimatedCompletion: data.estimatedCompletion,
          notes: data.notes,
        });
        const orderId = orderResult.insertId;

        const accountIds = new Map<string, number>();
        for (const account of data.accounts) {
          const { key, ...values } = account;
          const [result] = await tx.insert(tbOrderAccount).values({ orderId, ...values });
          accountIds.set(key, result.insertId);
        }

        const context = await loadProductContext(
          tx,
          data.gameId,
          data.items.map((i) => i.productId),
        );
        for (const item of data.items) {
          await insertItem(tx, orderId, accountIds.get(item.accountKey)!, item, context);
        }
        await recalcOrderTotal(tx, orderId);
        const [saved] = await tx.select({ totalPrice: tbOrder.totalPrice }).from(tbOrder).where(eq(tbOrder.orderId, orderId));
        const totalPrice = saved!.totalPrice;
        if (guard && toCents(totalPrice) !== guard.expectedTotalCents) {
          throw new ServiceError("Harga baru saja berubah. Muat ulang halaman lalu pesan lagi.");
        }
        return { orderId, orderCode, totalPrice };
      });
    } catch (err) {
      if (attempt < 3 && isOrderCodeConflict(err)) continue; // ulangi bila kode bentrok
      throw toServiceError(err);
    }
  }
}

/**
 * Order yang dibuat pelanggan sendiri (halaman publik, tanpa login): satu akun game, tanpa produk
 * harga manual. Data pelanggan lama (nama, Discord utama, TikTok) tidak pernah diubah dari sini,
 * karena siapa pun bisa mengetik UID orang lain.
 */
export async function createSelfOrder(input: SelfOrderInput) {
  const data = selfOrderSchema.parse(input);
  const [manual] = await db
    .select({ productName: viewActivePricelist.productName })
    .from(viewActivePricelist)
    .where(
      and(
        inArray(
          viewActivePricelist.productId,
          data.items.map((item) => item.productId),
        ),
        eq(viewActivePricelist.isManualPrice, 1),
      ),
    )
    .limit(1);
  if (manual) throw new ServiceError(`"${manual.productName}" hanya bisa dipesan lewat admin.`);

  return createOrder(
    null,
    {
      gameId: data.gameId,
      customer: { gameUid: data.gameUid, customerName: data.customerName },
      discordUserId: data.discordUserId ?? "",
      discordUsername: data.discordUsername,
      setDiscordAsDefault: false,
      estimatedCompletion: "",
      notes: "",
      accounts: [{ key: "1", accountLabel: "Akun 1", gameUid: data.gameUid, gameServer: data.gameServer ?? "" }],
      items: data.items.map((item) => ({ accountKey: "1", ...item, unitPrice: "", startDate: "" })),
    },
    { expectedTotalCents: data.expectedTotalCents },
  );
}

// ------------------------------------------------------------------ baca order

export type OrderListFilter = {
  status?: OrderStatus;
  /** Hanya order dengan bukti pelanggan yang menunggu konfirmasi. */
  needsReview?: boolean;
  q?: string;
  page?: number;
};
export const ORDER_PAGE_SIZE = 30;

const hasPendingProof = sql<boolean>`EXISTS (SELECT 1 FROM tb_payment_submission WHERE tb_payment_submission.order_id = ${tbOrder.orderId} AND tb_payment_submission.submission_status = 'pending')`;

/** Tip di bukti yang menunggu konfirmasi; null bila tidak ada bukti yang menunggu. */
const pendingTip = sql<string | null>`(SELECT tb_payment_submission.tip_amount FROM tb_payment_submission WHERE tb_payment_submission.order_id = ${tbOrder.orderId} AND tb_payment_submission.submission_status = 'pending' LIMIT 1)`;

/** Jumlah bukti pelanggan yang menunggu konfirmasi. */
export async function countPendingProofs(): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(tbPaymentSubmission)
    .where(eq(tbPaymentSubmission.submissionStatus, "pending"));
  return row?.value ?? 0;
}

export async function listOrders(filter: OrderListFilter) {
  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(tbOrder.orderStatus, filter.status));
  if (filter.needsReview) conditions.push(hasPendingProof);
  const q = filter.q?.trim();
  if (q) {
    const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(
      or(
        like(tbOrder.orderCode, pattern),
        like(tbCustomer.customerName, pattern),
        like(tbCustomer.gameUid, pattern),
      )!,
    );
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const page = Math.max(1, filter.page ?? 1);

  const [rows, [total]] = await Promise.all([
    db
      .select({
        orderId: tbOrder.orderId,
        orderCode: tbOrder.orderCode,
        orderDate: tbOrder.orderDate,
        orderStatus: tbOrder.orderStatus,
        totalPrice: tbOrder.totalPrice,
        estimatedCompletion: tbOrder.estimatedCompletion,
        customerName: tbCustomer.customerName,
        customerUid: tbCustomer.gameUid,
        gameCode: tbGame.gameCode,
        adminId: tbOrder.adminId,
        hasPendingProof: hasPendingProof.mapWith(Boolean),
        pendingTip,
        accountCount: sql<number>`(SELECT COUNT(*) FROM tb_order_account WHERE tb_order_account.order_id = ${tbOrder.orderId})`.mapWith(
          Number,
        ),
      })
      .from(tbOrder)
      .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
      .innerJoin(tbGame, eq(tbGame.gameId, tbOrder.gameId))
      .where(where)
      .orderBy(desc(tbOrder.orderDate), desc(tbOrder.orderId))
      .limit(ORDER_PAGE_SIZE)
      .offset((page - 1) * ORDER_PAGE_SIZE),
    db
      .select({ value: count() })
      .from(tbOrder)
      .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
      .where(where),
  ]);
  return { rows, total: total?.value ?? 0, page, pageSize: ORDER_PAGE_SIZE };
}

export async function getOrderDetail(orderId: number) {
  const uploader = alias(tbAdmin, "uploader");
  const [order] = await db
    .select({
      orderId: tbOrder.orderId,
      orderCode: tbOrder.orderCode,
      orderDate: tbOrder.orderDate,
      orderStatus: tbOrder.orderStatus,
      totalPrice: tbOrder.totalPrice,
      estimatedCompletion: tbOrder.estimatedCompletion,
      notes: tbOrder.notes,
      gameId: tbOrder.gameId,
      gameName: tbGame.gameName,
      /** null = self order dari pelanggan. */
      adminName: tbAdmin.adminName,
      customerId: tbCustomer.customerId,
      customerName: tbCustomer.customerName,
      customerUid: tbCustomer.gameUid,
      tiktokUsername: tbCustomer.tiktokUsername,
      discordUserId: tbOrder.discordUserId,
      discordUsername: tbOrder.discordUsername,
    })
    .from(tbOrder)
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .innerJoin(tbGame, eq(tbGame.gameId, tbOrder.gameId))
    .leftJoin(tbAdmin, eq(tbAdmin.adminId, tbOrder.adminId))
    .where(eq(tbOrder.orderId, orderId))
    .limit(1);
  if (!order) return null;

  const [accounts, details, [payment], submissions] = await Promise.all([
    db
      .select({
        orderAccountId: tbOrderAccount.orderAccountId,
        accountLabel: tbOrderAccount.accountLabel,
        gameUid: tbOrderAccount.gameUid,
        gameServer: tbOrderAccount.gameServer,
        discordTicketId: tbOrderAccount.discordTicketId,
        ticketClosedAt: tbOrderAccount.ticketClosedAt,
      })
      .from(tbOrderAccount)
      .where(eq(tbOrderAccount.orderId, orderId))
      .orderBy(asc(tbOrderAccount.orderAccountId)),
    db
      .select({
        orderDetailId: tbOrderDetail.orderDetailId,
        orderAccountId: tbOrderDetail.orderAccountId,
        parentDetailId: tbOrderDetail.parentDetailId,
        productId: tbOrderDetail.productId,
        productName: tbOrderDetail.productName,
        unitPrice: tbOrderDetail.unitPrice,
        qty: tbOrderDetail.qty,
        subtotal: tbOrderDetail.subtotal,
        startDate: tbOrderDetail.startDate,
        endDate: tbOrderDetail.endDate,
        detailStatus: tbOrderDetail.detailStatus,
        serviceType: tbProduct.serviceType,
        progressTracking: tbProduct.progressTracking,
        unit: tbProduct.unit,
      })
      .from(tbOrderDetail)
      .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
      .where(eq(tbOrderDetail.orderId, orderId))
      .orderBy(asc(tbOrderDetail.orderDetailId)),
    db
      .select({
        paymentId: tbPayment.paymentId,
        paymentMethod: tbPayment.paymentMethod,
        amount: tbPayment.amount,
        tipAmount: tbPayment.tipAmount,
        proofPath: tbPayment.proofPath,
        proofDeletedAt: tbPayment.proofDeletedAt,
        paymentDate: tbPayment.paymentDate,
        uploadedByName: uploader.adminName,
      })
      .from(tbPayment)
      .leftJoin(uploader, eq(uploader.adminId, tbPayment.uploadedBy))
      .where(eq(tbPayment.orderId, orderId))
      .limit(1),
    listSubmissions(orderId),
  ]);

  return { ...order, accounts, details, payment: payment ?? null, submissions };
}
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

// ------------------------------------------------------------------ ubah order

/**
 * Ubah estimasi, catatan, dan akun Discord order. Discord User ID tidak bisa diganti
 * selama masih ada tiket terbuka, karena izin channel tiket milik akun Discord lama.
 */
export async function updateOrderInfo(orderId: number, input: OrderInfoInput) {
  const data = orderInfoSchema.parse(input);
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    assertNotFinal(order.orderStatus);
    if (order.discordUserId !== data.discordUserId && (await countOpenTickets(tx, orderId)) > 0) {
      throw new ServiceError("Discord User ID tidak bisa diganti selama masih ada tiket terbuka. Tutup tiketnya dulu.");
    }
    await tx.update(tbOrder).set(data).where(eq(tbOrder.orderId, orderId));
  });
}

async function countOpenTickets(tx: Tx, orderId: number) {
  const [row] = await tx
    .select({ total: count() })
    .from(tbOrderAccount)
    .where(
      and(
        eq(tbOrderAccount.orderId, orderId),
        isNotNull(tbOrderAccount.discordTicketId),
        isNull(tbOrderAccount.ticketClosedAt),
      ),
    );
  return row?.total ?? 0;
}

/** Perubahan status manual (alur di lib/status.ts). Lunas hanya lewat upload bukti (trigger DB). */
export async function changeOrderStatus(orderId: number, status: OrderStatus) {
  const to = orderStatusSchema.parse(status);
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!canTransition(order.orderStatus, to)) {
      throw new ServiceError(
        to === "paid"
          ? "Status Lunas diberikan otomatis saat bukti pembayaran diupload."
          : "Perubahan status ini tidak diizinkan.",
      );
    }
    await tx.update(tbOrder).set({ orderStatus: to }).where(eq(tbOrder.orderId, orderId));
    if (to === "cancelled") await closePendingSubmissions(tx, orderId);
  });
}

// akun ---------------------------------------------------------------

export async function addOrderAccount(orderId: number, input: AccountInput) {
  const data = accountSchema.parse(input);
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    assertNotFinal(order.orderStatus);
    await tx.insert(tbOrderAccount).values({ orderId, ...data });
  });
}

export async function updateOrderAccount(orderAccountId: number, input: AccountInput) {
  const data = accountSchema.parse(input);
  await db.transaction(async (tx) => {
    const [account] = await tx
      .select({ orderId: tbOrderAccount.orderId })
      .from(tbOrderAccount)
      .where(eq(tbOrderAccount.orderAccountId, orderAccountId))
      .limit(1);
    if (!account) throw new ServiceError("Akun tidak ditemukan.");
    const order = await lockOrder(tx, account.orderId);
    assertNotFinal(order.orderStatus);
    await tx.update(tbOrderAccount).set(data).where(eq(tbOrderAccount.orderAccountId, orderAccountId));
  });
}

/** Hapus akun (beserta itemnya) hanya saat menunggu bayar; minimal 1 akun tersisa. */
export async function deleteOrderAccount(orderAccountId: number) {
  return db.transaction(async (tx) => {
    const [account] = await tx
      .select({ orderId: tbOrderAccount.orderId })
      .from(tbOrderAccount)
      .where(eq(tbOrderAccount.orderAccountId, orderAccountId))
      .limit(1);
    if (!account) throw new ServiceError("Akun tidak ditemukan.");
    const order = await lockOrder(tx, account.orderId);
    assertPending(order.orderStatus);
    const [{ value: accountCount } = { value: 0 }] = await tx
      .select({ value: count() })
      .from(tbOrderAccount)
      .where(eq(tbOrderAccount.orderId, account.orderId));
    if (accountCount <= 1) throw new ServiceError("Order minimal punya 1 akun.");
    await tx.delete(tbOrderAccount).where(eq(tbOrderAccount.orderAccountId, orderAccountId));
    await recalcOrderTotal(tx, account.orderId);
    return account.orderId;
  });
}

// item ---------------------------------------------------------------

export async function addOrderItem(orderId: number, input: AddOrderItemInput) {
  const data = addOrderItemSchema.parse(input);
  try {
    await db.transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      assertPending(order.orderStatus);
      const [account] = await tx
        .select({ id: tbOrderAccount.orderAccountId })
        .from(tbOrderAccount)
        .where(and(eq(tbOrderAccount.orderAccountId, data.orderAccountId), eq(tbOrderAccount.orderId, orderId)))
        .limit(1);
      if (!account) throw new ServiceError("Akun bukan milik order ini.");
      const context = await loadProductContext(tx, order.gameId, [data.productId]);
      await insertItem(tx, orderId, data.orderAccountId, data, context);
      await recalcOrderTotal(tx, orderId);
    });
  } catch (err) {
    throw toServiceError(err);
  }
}

/** Hapus baris utama (anak paket ikut terhapus) saat menunggu bayar; minimal 1 item tersisa. */
export async function removeOrderItem(orderDetailId: number) {
  return db.transaction(async (tx) => {
    const [detail] = await tx
      .select({ orderId: tbOrderDetail.orderId, parentDetailId: tbOrderDetail.parentDetailId })
      .from(tbOrderDetail)
      .where(eq(tbOrderDetail.orderDetailId, orderDetailId))
      .limit(1);
    if (!detail) throw new ServiceError("Item tidak ditemukan.");
    if (detail.parentDetailId !== null) throw new ServiceError("Isi paket tidak bisa dihapus sendiri; hapus paketnya.");
    const order = await lockOrder(tx, detail.orderId);
    assertPending(order.orderStatus);
    const [{ value: topLevel } = { value: 0 }] = await tx
      .select({ value: count() })
      .from(tbOrderDetail)
      .where(and(eq(tbOrderDetail.orderId, detail.orderId), isNull(tbOrderDetail.parentDetailId)));
    if (topLevel <= 1) throw new ServiceError("Order minimal punya 1 item. Batalkan order bila perlu.");
    await tx.delete(tbOrderDetail).where(eq(tbOrderDetail.orderDetailId, orderDetailId));
    await recalcOrderTotal(tx, detail.orderId);
    return detail.orderId;
  });
}

/** Ubah status item dan/atau tanggal mulai (tanggal selesai item harian/mingguan dihitung ulang). */
export async function updateOrderItem(
  orderDetailId: number,
  input: { detailStatus: DetailStatus; startDate: string | null },
) {
  const detailStatus = detailStatusSchema.parse(input.detailStatus);
  const startDate = input.startDate && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ? input.startDate : null;
  return db.transaction(async (tx) => {
    const [detail] = await tx
      .select({
        orderId: tbOrderDetail.orderId,
        qty: tbOrderDetail.qty,
        startDate: tbOrderDetail.startDate,
        progressTracking: tbProduct.progressTracking,
      })
      .from(tbOrderDetail)
      .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
      .where(eq(tbOrderDetail.orderDetailId, orderDetailId))
      .limit(1);
    if (!detail) throw new ServiceError("Item tidak ditemukan.");
    const order = await lockOrder(tx, detail.orderId);
    assertNotFinal(order.orderStatus);
    // Log progres terikat ke periode item: tanggal mulai dikunci setelah ada log.
    if (startDate !== detail.startDate && (await countProgressLogs(tx, orderDetailId)) > 0) {
      throw new ServiceError("Tanggal mulai tidak bisa diubah karena item sudah punya log progres.");
    }
    await tx
      .update(tbOrderDetail)
      .set({ detailStatus, startDate, endDate: trackedEndDate(detail.progressTracking, startDate, detail.qty) })
      .where(eq(tbOrderDetail.orderDetailId, orderDetailId));
    return detail.orderId;
  });
}
