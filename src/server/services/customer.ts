import "server-only";
import { count, desc, eq, like, or, sql } from "drizzle-orm";
import { gameUidSchema } from "@/lib/game-uid";
import { customerSchema, customerUidSchema, type CustomerInput, type CustomerUidInput } from "@/lib/validation/order";
import { db, type Tx } from "@/server/db";
import { tbCustomer } from "@/server/db/schema";
import { ServiceError, toServiceError } from "./errors";

/** Akun Discord yang dipakai sebuah order. */
export type OrderDiscordAccount = { discordUserId: string | null; discordUsername: string | null };

export type CustomerSummary = {
  customerId: number;
  customerName: string;
  /** UID game utama; null = pelanggan lama yang belum dilengkapi. */
  gameUid: string | null;
  /** Default akun Discord (terakhir dipakai); order bisa memakai akun lain. */
  discordId: string | null;
  discordUsername: string | null;
  tiktokUsername: string | null;
};

const customerColumns = {
  customerId: tbCustomer.customerId,
  customerName: tbCustomer.customerName,
  gameUid: tbCustomer.gameUid,
  discordId: tbCustomer.discordId,
  discordUsername: tbCustomer.discordUsername,
  tiktokUsername: tbCustomer.tiktokUsername,
};

/**
 * Cari pelanggan lewat UID game utama (dinormalisasi dengan gameUidSchema).
 * UID yang tidak valid dianggap tidak ditemukan.
 */
export async function findCustomerByUid(gameUid: string): Promise<CustomerSummary | null> {
  const parsed = gameUidSchema.safeParse(gameUid);
  if (!parsed.success) return null;
  const [customer] = await db
    .select(customerColumns)
    .from(tbCustomer)
    .where(eq(tbCustomer.gameUid, parsed.data))
    .limit(1);
  return customer ?? null;
}

/**
 * Pakai pelanggan yang sudah terdaftar dengan UID ini, atau buat pelanggan baru.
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
    .where(eq(tbCustomer.gameUid, data.gameUid))
    .for("update");
  if (!existing) {
    const [result] = await tx.insert(tbCustomer).values({
      customerName: data.customerName,
      gameUid: data.gameUid,
      tiktokUsername: data.tiktokUsername,
      discordId: discord.discordUserId,
      discordUsername: discord.discordUsername,
    });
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

/** Isi atau perbaiki UID game utama (pelanggan lama hasil migrasi 010 bisa belum punya UID). */
export async function updateCustomerUid(customerId: number, input: CustomerUidInput): Promise<void> {
  const { gameUid } = customerUidSchema.parse(input);
  const [customer] = await db
    .select({ customerId: tbCustomer.customerId })
    .from(tbCustomer)
    .where(eq(tbCustomer.customerId, customerId))
    .limit(1);
  if (!customer) throw new ServiceError("Pelanggan tidak ditemukan.");
  try {
    await db.update(tbCustomer).set({ gameUid }).where(eq(tbCustomer.customerId, customerId));
  } catch (err) {
    throw toServiceError(err, { duplicate: "UID game ini sudah dipakai pelanggan lain." });
  }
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

/** Daftar pelanggan (cari nama / UID game / TikTok), urut order terakhir terbaru. */
export async function listCustomers(filter: { q?: string; page?: number }) {
  const q = filter.q?.trim();
  const where = q
    ? (() => {
        const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
        const tiktokPattern = `%${q.replace(/^@+/, "").replace(/[%_\\]/g, "\\$&")}%`;
        return or(
          like(tbCustomer.customerName, pattern),
          like(tbCustomer.gameUid, pattern),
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
