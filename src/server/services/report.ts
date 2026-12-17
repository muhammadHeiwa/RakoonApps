import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { buildCategoryTree, flattenTree } from "@/lib/category-tree";
import type { ContactType, ProgressTracking } from "@/lib/constants";
import { datesBetween, monthsBetween } from "@/lib/report";
import { toCents } from "@/lib/simulator";
import type { OrderStatus, PaymentMethod } from "@/lib/status";
import { reportFilterSchema, type ReportFilterInput } from "@/lib/validation/report";
import { db } from "@/server/db";
import {
  tbAdmin,
  tbCategory,
  tbCustomer,
  tbOrder,
  tbOrderAccount,
  tbOrderDetail,
  tbPayment,
  tbProduct,
} from "@/server/db/schema";

/**
 * Data laporan Excel (khusus owner). Definisi (keputusan pemilik, sama dengan dashboard):
 * - Filter tanggal + status berlaku pada TANGGAL PESAN untuk transaksi, detail, terlaris, pelanggan.
 * - Pendapatan = pembayaran per TANGGAL BAYAR dalam rentang, order dibatalkan tidak dihitung
 *   (filter status tidak berlaku di sini).
 * - Detail penjualan & terlaris hanya baris yang dibeli langsung (isi paket berharga 0 tidak ikut).
 * - Progres: item harian/mingguan (termasuk isi paket) dari pesanan sesuai filter, item dibatalkan tidak ikut.
 * Kolom yang TIDAK pernah diambil: notes, proof_path, discord_ticket_id, password_hash.
 */

export type ReportTransaction = {
  orderId: number;
  orderCode: string;
  orderDate: string;
  customerId: number;
  customerName: string;
  contactType: ContactType;
  contactValue: string;
  tiktokUsername: string | null;
  adminName: string;
  accountCount: number;
  totalPrice: string;
  paymentMethod: PaymentMethod | null;
  paymentDate: string | null;
  orderStatus: OrderStatus;
};

export type ReportDetail = {
  orderCode: string;
  orderDate: string;
  accountLabel: string;
  productId: number;
  productName: string;
  category: string;
  qty: number;
  unitPrice: string;
  subtotal: string;
};

export type RevenuePoint = { key: string; payments: number; revenueCents: number };

export type BestSeller = { productId: number; productName: string; timesOrdered: number; totalQty: number; revenueCents: number };

export type ReportCustomer = {
  customerId: number;
  customerName: string;
  contactType: ContactType;
  contactValue: string;
  tiktokUsername: string | null;
  orderCount: number;
  spentCents: number;
  lastOrderDate: string;
};

export type ReportProgress = {
  orderCode: string;
  accountLabel: string;
  productName: string;
  tracking: Exclude<ProgressTracking, "none">;
  /** Target = qty (jumlah hari / minggu). */
  target: number;
  done: number;
  missed: number;
  /** target − selesai − terlewat, minimal 0. */
  unlogged: number;
};

export type ReportSummary = {
  totalOrders: number;
  paidOrders: number;
  revenueCents: number;
  paymentCount: number;
  averageCents: number;
  activeCustomers: number;
};

export type ReportData = {
  filter: { from: string; to: string; statuses: OrderStatus[] };
  summary: ReportSummary;
  transactions: ReportTransaction[];
  details: ReportDetail[];
  dailyRevenue: RevenuePoint[];
  monthlyRevenue: RevenuePoint[];
  bestSellers: BestSeller[];
  customers: ReportCustomer[];
  progress: ReportProgress[];
};

const accountCount = sql<number>`(SELECT COUNT(*) FROM tb_order_account WHERE tb_order_account.order_id = tb_order.order_id)`.mapWith(
  Number,
);

const progressCount = (status: "done" | "missed") =>
  sql<number>`(SELECT COUNT(*) FROM tb_progress_log WHERE tb_progress_log.order_detail_id = tb_order_detail.order_detail_id AND tb_progress_log.progress_status = ${status})`.mapWith(
    Number,
  );

/** Jalur kategori lengkap per category_id, mis. "Endgame > Memory of Chaos". */
async function categoryPaths() {
  const rows = await db
    .select({
      categoryId: tbCategory.categoryId,
      parentId: tbCategory.parentId,
      categoryName: tbCategory.categoryName,
      sortOrder: tbCategory.sortOrder,
      isActive: tbCategory.isActive,
    })
    .from(tbCategory);
  return new Map(flattenTree(buildCategoryTree(rows)).map((node) => [node.categoryId, node.path]));
}

/** Jumlahkan pembayaran per kunci (tanggal/bulan); kunci tanpa pembayaran tetap muncul dengan 0. */
function revenueSeries(keys: string[], payments: { key: string; cents: number }[]): RevenuePoint[] {
  const byKey = new Map(keys.map((key) => [key, { key, payments: 0, revenueCents: 0 }]));
  for (const payment of payments) {
    const point = byKey.get(payment.key);
    if (!point) continue;
    point.payments += 1;
    point.revenueCents += payment.cents;
  }
  return [...byKey.values()];
}

export async function getReportData(input: ReportFilterInput): Promise<ReportData> {
  const filter = reportFilterSchema.parse(input);
  const start = `${filter.from} 00:00:00`;
  const end = `${filter.to} 23:59:59`;
  const orderInFilter = and(
    gte(tbOrder.orderDate, start),
    lte(tbOrder.orderDate, end),
    inArray(tbOrder.orderStatus, filter.statuses),
  );

  const [transactions, detailRows, paymentRows, paths, progressRows] = await Promise.all([
    db
      .select({
        orderId: tbOrder.orderId,
        orderCode: tbOrder.orderCode,
        orderDate: tbOrder.orderDate,
        customerId: tbCustomer.customerId,
        customerName: tbCustomer.customerName,
        contactType: tbCustomer.contactType,
        contactValue: tbCustomer.contactValue,
        tiktokUsername: tbCustomer.tiktokUsername,
        adminName: tbAdmin.adminName,
        accountCount,
        totalPrice: tbOrder.totalPrice,
        paymentMethod: tbPayment.paymentMethod,
        paymentDate: tbPayment.paymentDate,
        orderStatus: tbOrder.orderStatus,
      })
      .from(tbOrder)
      .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
      .innerJoin(tbAdmin, eq(tbAdmin.adminId, tbOrder.adminId))
      .leftJoin(tbPayment, eq(tbPayment.orderId, tbOrder.orderId))
      .where(orderInFilter)
      .orderBy(asc(tbOrder.orderDate), asc(tbOrder.orderId)),
    db
      .select({
        orderCode: tbOrder.orderCode,
        orderDate: tbOrder.orderDate,
        accountLabel: tbOrderAccount.accountLabel,
        productId: tbOrderDetail.productId,
        productName: tbOrderDetail.productName,
        currentProductName: tbProduct.productName,
        categoryId: tbProduct.categoryId,
        qty: tbOrderDetail.qty,
        unitPrice: tbOrderDetail.unitPrice,
        subtotal: tbOrderDetail.subtotal,
      })
      .from(tbOrderDetail)
      .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderDetail.orderId))
      .innerJoin(tbOrderAccount, eq(tbOrderAccount.orderAccountId, tbOrderDetail.orderAccountId))
      .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
      .where(and(orderInFilter, isNull(tbOrderDetail.parentDetailId)))
      .orderBy(asc(tbOrder.orderDate), asc(tbOrder.orderId), asc(tbOrderDetail.orderDetailId)),
    db
      .select({ paymentDate: tbPayment.paymentDate, amount: tbPayment.amount })
      .from(tbPayment)
      .innerJoin(tbOrder, eq(tbOrder.orderId, tbPayment.orderId))
      .where(and(gte(tbPayment.paymentDate, start), lte(tbPayment.paymentDate, end), ne(tbOrder.orderStatus, "cancelled"))),
    categoryPaths(),
    db
      .select({
        orderCode: tbOrder.orderCode,
        accountLabel: tbOrderAccount.accountLabel,
        productName: tbOrderDetail.productName,
        tracking: tbProduct.progressTracking,
        qty: tbOrderDetail.qty,
        done: progressCount("done"),
        missed: progressCount("missed"),
      })
      .from(tbOrderDetail)
      .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderDetail.orderId))
      .innerJoin(tbOrderAccount, eq(tbOrderAccount.orderAccountId, tbOrderDetail.orderAccountId))
      .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
      .where(
        and(
          orderInFilter,
          inArray(tbProduct.progressTracking, ["daily", "weekly"]),
          ne(tbOrderDetail.detailStatus, "cancelled"),
        ),
      )
      .orderBy(asc(tbOrder.orderDate), asc(tbOrder.orderId), asc(tbOrderDetail.orderDetailId)),
  ]);

  const progress: ReportProgress[] = progressRows.map((row) => ({
    orderCode: row.orderCode,
    accountLabel: row.accountLabel,
    productName: row.productName,
    tracking: row.tracking === "weekly" ? "weekly" : "daily",
    target: row.qty,
    done: row.done,
    missed: row.missed,
    unlogged: Math.max(0, row.qty - row.done - row.missed),
  }));

  const details: ReportDetail[] = detailRows.map((row) => ({
    orderCode: row.orderCode,
    orderDate: row.orderDate,
    accountLabel: row.accountLabel,
    productId: row.productId,
    productName: row.productName,
    category: paths.get(row.categoryId) ?? "",
    qty: row.qty,
    unitPrice: row.unitPrice,
    subtotal: row.subtotal ?? "0",
  }));

  // Pendapatan per tanggal bayar.
  const payments = paymentRows.map((row) => ({ date: row.paymentDate.slice(0, 10), cents: toCents(row.amount) }));
  const dailyRevenue = revenueSeries(
    datesBetween(filter.from, filter.to),
    payments.map((p) => ({ key: p.date, cents: p.cents })),
  );
  const monthlyRevenue = revenueSeries(
    monthsBetween(filter.from, filter.to),
    payments.map((p) => ({ key: p.date.slice(0, 7), cents: p.cents })),
  );

  // Produk terlaris (nama produk saat ini; baris paket dihitung sebagai produk paket).
  const sellers = new Map<number, BestSeller>();
  for (const row of detailRows) {
    const seller = sellers.get(row.productId) ?? {
      productId: row.productId,
      productName: row.currentProductName,
      timesOrdered: 0,
      totalQty: 0,
      revenueCents: 0,
    };
    seller.timesOrdered += 1;
    seller.totalQty += row.qty;
    seller.revenueCents += toCents(row.subtotal ?? "0");
    sellers.set(row.productId, seller);
  }
  const bestSellers = [...sellers.values()].sort(
    (a, b) => b.timesOrdered - a.timesOrdered || b.revenueCents - a.revenueCents || a.productName.localeCompare(b.productName),
  );

  // Pelanggan yang punya pesanan dalam filter.
  const customersById = new Map<number, ReportCustomer>();
  for (const order of transactions) {
    const customer = customersById.get(order.customerId) ?? {
      customerId: order.customerId,
      customerName: order.customerName,
      contactType: order.contactType,
      contactValue: order.contactValue,
      tiktokUsername: order.tiktokUsername,
      orderCount: 0,
      spentCents: 0,
      lastOrderDate: order.orderDate,
    };
    customer.orderCount += 1;
    customer.spentCents += toCents(order.totalPrice);
    if (order.orderDate > customer.lastOrderDate) customer.lastOrderDate = order.orderDate;
    customersById.set(order.customerId, customer);
  }
  const customers = [...customersById.values()].sort(
    (a, b) => b.spentCents - a.spentCents || a.customerName.localeCompare(b.customerName),
  );

  const revenueCents = payments.reduce((sum, p) => sum + p.cents, 0);
  return {
    filter: { from: filter.from, to: filter.to, statuses: filter.statuses },
    summary: {
      totalOrders: transactions.length,
      paidOrders: transactions.filter((order) => order.paymentDate !== null).length,
      revenueCents,
      paymentCount: payments.length,
      averageCents: payments.length > 0 ? Math.round(revenueCents / payments.length) : 0,
      activeCustomers: customersById.size,
    },
    transactions,
    details,
    dailyRevenue,
    monthlyRevenue,
    bestSellers,
    customers,
    progress,
  };
}
