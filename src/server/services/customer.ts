import "server-only";
import { eq } from "drizzle-orm";
import { normalizeWhatsapp } from "@/lib/phone";
import { customerSchema, type CustomerInput } from "@/lib/validation/order";
import { db, type Tx } from "@/server/db";
import { tbCustomer } from "@/server/db/schema";

export type CustomerSummary = {
  customerId: number;
  customerName: string;
  whatsappNumber: string;
  discordId: string | null;
  discordUsername: string | null;
};

const customerColumns = {
  customerId: tbCustomer.customerId,
  customerName: tbCustomer.customerName,
  whatsappNumber: tbCustomer.whatsappNumber,
  discordId: tbCustomer.discordId,
  discordUsername: tbCustomer.discordUsername,
};

/** Cari pelanggan lewat nomor WA (dinormalisasi ke 08xx). */
export async function findCustomerByWhatsapp(whatsapp: string): Promise<CustomerSummary | null> {
  const [customer] = await db
    .select(customerColumns)
    .from(tbCustomer)
    .where(eq(tbCustomer.whatsappNumber, normalizeWhatsapp(whatsapp)))
    .limit(1);
  return customer ?? null;
}

/**
 * Pakai pelanggan yang sudah terdaftar dengan nomor WA ini (data lama tidak diubah),
 * atau buat pelanggan baru. Dipanggil di dalam transaksi order.
 */
export async function getOrCreateCustomer(tx: Tx, input: CustomerInput): Promise<number> {
  const data = customerSchema.parse(input);
  const [existing] = await tx
    .select({ customerId: tbCustomer.customerId })
    .from(tbCustomer)
    .where(eq(tbCustomer.whatsappNumber, data.whatsappNumber))
    .for("update");
  if (existing) return existing.customerId;
  const [result] = await tx.insert(tbCustomer).values(data);
  return result.insertId;
}
