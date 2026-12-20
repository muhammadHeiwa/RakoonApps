import "server-only";
import { and, count, desc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { DAILY_DAYS, fillSeries, lastNDates, lastNMonths, MONTHLY_MONTHS } from "@/lib/dashboard";
import { todayJakarta } from "@/lib/format";
import { db } from "@/server/db";
import { tbOrder, tbOrderDetail, tbPayment, tbProduct, viewMonthlyRevenue } from "@/server/db/schema";
import { listOrders } from "./order";
import { getTestimonialStats } from "./testimonial";

/** Penjualan dan tip harian: pembayaran per tanggal bayar, order batal tidak dihitung. */
async function dailyRevenue(dates: string[]) {
  const day = sql<string>`DATE_FORMAT(${tbPayment.paymentDate}, '%Y-%m-%d')`;
  const rows = await db
    .select({
      key: day,
      revenue: sql<string>`SUM(${tbPayment.amount})`,
      tip: sql<string>`SUM(${tbPayment.tipAmount})`,
      orders: sql<number>`COUNT(${tbPayment.orderId})`.mapWith(Number),
    })
    .from(tbPayment)
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbPayment.orderId))
    .where(and(ne(tbOrder.orderStatus, "cancelled"), gte(tbPayment.paymentDate, `${dates[0]} 00:00:00`)))
    .groupBy(day);
  return fillSeries(dates, rows);
}

/** Penjualan dan tip bulanan dari view_monthly_revenue. */
async function monthlyRevenue(months: string[]) {
  const rows = await db
    .select({
      key: viewMonthlyRevenue.month,
      revenue: viewMonthlyRevenue.totalRevenue,
      tip: viewMonthlyRevenue.totalTip,
      orders: viewMonthlyRevenue.totalOrders,
    })
    .from(viewMonthlyRevenue)
    .where(gte(viewMonthlyRevenue.month, months[0]!));
  return fillSeries(
    months,
    rows.flatMap((row) => (row.key ? [{ key: row.key, revenue: row.revenue, tip: row.tip, orders: row.orders }] : [])),
  );
}

/** Produk terlaris: baris yang dibeli langsung (bukan isi paket) dari order tidak batal sejak `since`. */
async function bestSellers(since: string, limit = 10) {
  const timesOrdered = sql<number>`COUNT(${tbOrderDetail.orderDetailId})`.mapWith(Number);
  const revenue = sql<string>`SUM(${tbOrderDetail.subtotal})`;
  return db
    .select({
      productId: tbProduct.productId,
      productName: tbProduct.productName,
      unit: tbProduct.unit,
      timesOrdered,
      totalQty: sql<number>`SUM(${tbOrderDetail.qty})`.mapWith(Number),
      revenue,
    })
    .from(tbOrderDetail)
    .innerJoin(tbOrder, eq(tbOrder.orderId, tbOrderDetail.orderId))
    .innerJoin(tbProduct, eq(tbProduct.productId, tbOrderDetail.productId))
    .where(
      and(
        isNull(tbOrderDetail.parentDetailId),
        ne(tbOrder.orderStatus, "cancelled"),
        gte(tbOrder.orderDate, `${since} 00:00:00`),
      ),
    )
    .groupBy(tbProduct.productId, tbProduct.productName, tbProduct.unit)
    .orderBy(desc(timesOrdered), desc(revenue))
    .limit(limit);
}

async function countOrders(where: ReturnType<typeof and>) {
  const [row] = await db.select({ value: count() }).from(tbOrder).where(where);
  return row?.value ?? 0;
}

export async function getDashboard(today: string = todayJakarta()) {
  const dates = lastNDates(today, DAILY_DAYS);
  const months = lastNMonths(today, MONTHLY_MONTHS);
  const monthStart = `${today.slice(0, 7)}-01 00:00:00`;

  const [daily, monthly, top, recent, ordersThisMonth, ongoing, pendingPayment, testimonials] = await Promise.all([
    dailyRevenue(dates),
    monthlyRevenue(months),
    bestSellers(dates[0]!),
    listOrders({ page: 1 }),
    countOrders(and(ne(tbOrder.orderStatus, "cancelled"), gte(tbOrder.orderDate, monthStart))),
    countOrders(inArray(tbOrder.orderStatus, ["paid", "in_progress"])),
    countOrders(eq(tbOrder.orderStatus, "pending_payment")),
    getTestimonialStats(monthStart),
  ]);

  const todayPoint = daily.at(-1)!;
  const monthPoint = monthly.at(-1)!;
  return {
    today,
    daily,
    monthly,
    bestSellers: top,
    recentOrders: recent.rows.slice(0, 8),
    stats: {
      revenueToday: todayPoint.revenue,
      revenueThisMonth: monthPoint.revenue,
      tipThisMonth: monthPoint.tip,
      paymentsThisMonth: monthPoint.orders,
      ordersThisMonth,
      ongoing,
      pendingPayment,
      testimonials,
    },
  };
}
export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
