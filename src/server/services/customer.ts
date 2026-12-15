import "server-only";
import { eq } from "drizzle-orm";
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
 * Pakai pelanggan yang sudah terdaftar dengan nomor WA ini, atau buat pelanggan baru.
 * Dipanggil di dalam transaksi order.
 *
 * Akun Discord order:
 * - pelanggan baru: langsung jadi default pelanggan;
 * - pelanggan lama: menggantikan default hanya bila `setAsDefault` dan User ID terisi
 *   (mengosongkan Discord di order tidak menghapus default). Nama pelanggan lama tidak diubah.
 */
export async function getOrCreateCustomer(
  tx: Tx,
  input: CustomerInput,
  discord: OrderDiscordAccount & { setAsDefault: boolean },
): Promise<number> {
  const data = customerSchema.parse(input);
  const [existing] = await tx
    .select({ customerId: tbCustomer.customerId })
    .from(tbCustomer)
    .where(eq(tbCustomer.whatsappNumber, data.whatsappNumber))
    .for("update");
  if (!existing) {
    const [result] = await tx
      .insert(tbCustomer)
      .values({ ...data, discordId: discord.discordUserId, discordUsername: discord.discordUsername });
    return result.insertId;
  }
  if (discord.setAsDefault && discord.discordUserId) {
    await tx
      .update(tbCustomer)
      .set({ discordId: discord.discordUserId, discordUsername: discord.discordUsername })
      .where(eq(tbCustomer.customerId, existing.customerId));
  }
  return existing.customerId;
}
