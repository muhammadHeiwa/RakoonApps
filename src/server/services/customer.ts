import "server-only";
import { count, desc, eq, like, or, sql } from "drizzle-orm";
import { normalizeWhatsapp } from "@/lib/phone";
import { customerSchema, type CustomerInput } from "@/lib/validation/order";
import { db, type Tx } from "@/server/db";
import { tbCustomer } from "@/server/db/schema";

/** Akun Discord yang dipakai sebuah order. */
export type OrderDiscordAccount = { discordUserId: string | null; discordUsername: string | null };

export type CustomerSummary = {
  customerId: number;
  customerName: string;
  whatsappNumber: string;
  /** Default akun Discord (terakhir dipakai); order bisa memakai akun lain. */
  discordId: string | null;
  discordUsername: string | null;
  tiktokUsername: string | null;
};

const customerColumns = {
  customerId: tbCustomer.customerId,
  customerName: tbCustomer.customerName,
  whatsappNumber: tbCustomer.whatsappNumber,
  discordId: tbCustomer.discordId,
  discordUsername: tbCustomer.discordUsername,
  tiktokUsername: tbCustomer.tiktokUsername,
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
 * Pakai pelanggan yang sudah terdaftar dengan nomor WA ini, atau buat pelanggan baru.
 * Dipanggil di dalam transaksi order.
 *
 * Akun Discord order:
 * - pelanggan baru: langsung jadi default pelanggan;
 * - pelanggan lama: menggantikan default hanya bila `setAsDefault` dan User ID terisi
 *   (mengosongkan Discord di order tidak menghapus default). Nama pelanggan lama tidak diubah.
 *
 * Username TikTok pelanggan lama diperbarui bila diisi dan berbeda; dikosongkan tidak menghapus.
 */
export async function getOrCreateCustomer(
  tx: Tx,
  input: CustomerInput,
  discord: OrderDiscordAccount & { setAsDefault: boolean },
): Promise<number> {
  const data = customerSchema.parse(input);
  const [existing] = await tx
    .select({ customerId: tbCustomer.customerId, tiktokUsername: tbCustomer.tiktokUsername })
    .from(tbCustomer)
    .where(eq(tbCustomer.whatsappNumber, data.whatsappNumber))
    .for("update");
  if (!existing) {
    const [result] = await tx
      .insert(tbCustomer)
      .values({ ...data, discordId: discord.discordUserId, discordUsername: discord.discordUsername });
    return result.insertId;
  }

  const changes: Partial<typeof tbCustomer.$inferInsert> = {};
  if (discord.setAsDefault && discord.discordUserId) {
    changes.discordId = discord.discordUserId;
    changes.discordUsername = discord.discordUsername;
  }
  if (data.tiktokUsername && data.tiktokUsername !== existing.tiktokUsername) {
    changes.tiktokUsername = data.tiktokUsername;
  }
  if (Object.keys(changes).length > 0) {
    await tx.update(tbCustomer).set(changes).where(eq(tbCustomer.customerId, existing.customerId));
  }
  return existing.customerId;
}

// ------------------------------------------------------------------ daftar pelanggan

export const CUSTOMER_PAGE_SIZE = 30;

/**
 * Ringkasan order pelanggan; order yang dibatalkan tidak dihitung (sama dengan view_customer_summary).
 * `tb_customer.customer_id` ditulis langsung: pada query satu tabel Drizzle menulis kolom tanpa nama
 * tabel, sehingga di dalam subquery `customer_id` akan terbaca sebagai `tb_order.customer_id`.
 */
const ownOrders = sql.raw("FROM tb_order WHERE tb_order.customer_id = tb_customer.customer_id AND tb_order.order_status <> 'cancelled'");
const orderCount = sql<number>`(SELECT COUNT(*) ${ownOrders})`.mapWith(Number);
const totalSpent = sql<string>`(SELECT COALESCE(SUM(tb_order.total_price), 0) ${ownOrders})`;
const lastOrderDate = sql<string | null>`(SELECT MAX(tb_order.order_date) ${ownOrders})`;

/** Daftar pelanggan (cari nama / no. WA / TikTok), urut order terakhir terbaru. */
export async function listCustomers(filter: { q?: string; page?: number }) {
  const q = filter.q?.trim();
  const where = q
    ? (() => {
        const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
        const tiktokPattern = `%${q.replace(/^@+/, "").replace(/[%_\\]/g, "\\$&")}%`;
        return or(
          like(tbCustomer.customerName, pattern),
          like(tbCustomer.whatsappNumber, pattern),
          like(tbCustomer.tiktokUsername, tiktokPattern),
        );
      })()
    : undefined;
  const page = Math.max(1, filter.page ?? 1);

  const [rows, [total]] = await Promise.all([
    db
      .select({ ...customerColumns, orderCount, totalSpent, lastOrderDate, createdAt: tbCustomer.createdAt })
      .from(tbCustomer)
      .where(where)
      .orderBy(sql`${lastOrderDate} IS NULL`, desc(lastOrderDate), desc(tbCustomer.customerId))
      .limit(CUSTOMER_PAGE_SIZE)
      .offset((page - 1) * CUSTOMER_PAGE_SIZE),
    db.select({ value: count() }).from(tbCustomer).where(where),
  ]);
  return { rows, total: total?.value ?? 0, page, pageSize: CUSTOMER_PAGE_SIZE };
}
export type CustomerListRow = Awaited<ReturnType<typeof listCustomers>>["rows"][number];
