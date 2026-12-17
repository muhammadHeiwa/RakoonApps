import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { toCents } from "@/lib/simulator";
import { orderCheckSchema, type OrderCheckInput } from "@/lib/validation/order-check";
import { db } from "@/server/db";
import { viewOrderCheck } from "@/server/db/schema";

/**
 * Cek pesanan publik dari view_order_check. Kode order DAN kontak (WhatsApp/email) harus cocok;
 * bila salah satu tidak cocok hasilnya sama (null) agar tidak membocorkan data.
 * Kontak tidak ikut dikembalikan.
 */
export async function checkOrder(input: OrderCheckInput) {
  const { orderCode, contact } = orderCheckSchema.parse(input);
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
    .where(and(eq(viewOrderCheck.orderCode, orderCode), eq(viewOrderCheck.contactValue, contact.value)))
    .orderBy(asc(viewOrderCheck.accountLabel));

  const [first] = rows;
  if (!first) return null;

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
    accounts: [...accounts].map(([accountLabel, items]) => ({ accountLabel, items })),
  };
}
export type OrderCheckResult = NonNullable<Awaited<ReturnType<typeof checkOrder>>>;
