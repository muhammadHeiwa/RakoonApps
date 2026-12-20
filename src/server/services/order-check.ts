import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { todayJakarta } from "@/lib/format";
import { toCents } from "@/lib/simulator";
import { orderCheckSchema, type OrderCheckInput } from "@/lib/validation/order-check";
import { db } from "@/server/db";
import { tbOrder, tbPayment, viewOrderCheck } from "@/server/db/schema";
import { getPublicPaymentState } from "./payment-submission";
import { getPublicProgress } from "./progress";
import { getOpenTestimonialStage } from "./testimonial";

/**
 * Cek pesanan publik dari view_order_check. Kode order DAN UID game utama pelanggan harus cocok;
 * bila salah satu tidak cocok hasilnya sama (null) agar tidak membocorkan data.
 * UID tidak ikut dikembalikan.
 */
export async function checkOrder(input: OrderCheckInput) {
  const { orderCode, gameUid } = orderCheckSchema.parse(input);
  const rows = await db
    .select({
      orderCode: viewOrderCheck.orderCode,
      orderDate: viewOrderCheck.orderDate,
      orderStatus: viewOrderCheck.orderStatus,
      estimatedCompletion: viewOrderCheck.estimatedCompletion,
      accountLabel: viewOrderCheck.accountLabel,
      productName: viewOrderCheck.productName,
      qty: viewOrderCheck.qty,
      subtotal: viewOrderCheck.subtotal,
      detailStatus: viewOrderCheck.detailStatus,
    })
    .from(viewOrderCheck)
    .where(and(eq(viewOrderCheck.orderCode, orderCode), eq(viewOrderCheck.gameUid, gameUid)))
    .orderBy(asc(viewOrderCheck.accountLabel));

  const [first] = rows;
  if (!first) return null;

  // Pembayaran lewat QR hanya ditawarkan selama order menunggu bayar.
  const [order] = await db
    .select({ orderId: tbOrder.orderId, adminId: tbOrder.adminId, paidAmount: tbPayment.amount, paidTip: tbPayment.tipAmount })
    .from(tbOrder)
    .leftJoin(tbPayment, eq(tbPayment.orderId, tbOrder.orderId))
    .where(eq(tbOrder.orderCode, orderCode))
    .limit(1);
  const payment = order && first.orderStatus === "pending_payment" ? await getPublicPaymentState(order.orderId) : null;
  // Progres tampil setelah lunas; order batal tidak menampilkannya.
  const showProgress = first.orderStatus !== "pending_payment" && first.orderStatus !== "cancelled";
  const progress = order && showProgress ? await getPublicProgress(order.orderId) : [];

  const testimonialStage = order ? await getOpenTestimonialStage(order.orderId, first.orderStatus) : null;

  const accounts = new Map<string, { productName: string; qty: number; subtotal: string | null; detailStatus: typeof first.detailStatus }[]>();
  let totalCents = 0;
  for (const row of rows) {
    const items = accounts.get(row.accountLabel) ?? [];
    items.push({ productName: row.productName, qty: row.qty, subtotal: row.subtotal, detailStatus: row.detailStatus });
    accounts.set(row.accountLabel, items);
    totalCents += row.subtotal ? toCents(row.subtotal) : 0;
  }

  return {
    orderCode: first.orderCode,
    orderDate: first.orderDate,
    orderStatus: first.orderStatus,
    estimatedCompletion: first.estimatedCompletion,
    total: (totalCents / 100).toFixed(2),
    payment,
    /** Rincian pembayaran setelah lunas; null selama belum dibayar. */
    paid: order?.paidAmount && order.paidTip ? { amount: order.paidAmount, tip: order.paidTip } : null,
    progress,
    /** Testimoni yang perlu diminta sekarang; null = belum waktunya atau sudah dikirim. */
    testimonialStage,
    /** Hari ini (Jakarta) menurut server, untuk kalender progres. */
    today: todayJakarta(),
    /** Self order yang belum dibayar dibatalkan cron. */
    autoCancel: order?.adminId === null,
    accounts: [...accounts].map(([accountLabel, items]) => ({ accountLabel, items })),
  };
}
export type OrderCheckResult = NonNullable<Awaited<ReturnType<typeof checkOrder>>>;
