import "server-only";
import { eq } from "drizzle-orm";
import { formatDateData } from "@/lib/format";
import { ACCEPTED_PROOF_TYPES, MAX_PROOF_BYTES, paymentMethodSchema } from "@/lib/validation/order";
import { db } from "@/server/db";
import { tbOrder, tbPayment } from "@/server/db/schema";
import {
  convertProofToWebp,
  deleteProofFile,
  readProofFile,
  writeProofFile,
} from "@/server/proof-storage";
import { ServiceError, toServiceError } from "./errors";
import { randomOrderSuffix } from "./order-code";

export function validateProofFile(file: unknown): asserts file is File {
  if (!(file instanceof File) || file.size === 0) throw new ServiceError("Pilih file bukti pembayaran.");
  if (file.size > MAX_PROOF_BYTES) throw new ServiceError("Ukuran bukti maksimal 10 MB.");
  if (!(ACCEPTED_PROOF_TYPES as readonly string[]).includes(file.type)) {
    throw new ServiceError("Bukti harus berupa gambar JPG, PNG, atau WebP.");
  }
}

/**
 * Catat pembayaran penuh (1 per order) beserta bukti.
 * Status order menjadi "paid" OTOMATIS lewat trigger trg_payment_after_insert;
 * aplikasi tidak mengubah status order di sini.
 */
export async function recordPayment(orderId: number, adminId: number, method: unknown, file: unknown) {
  const paymentMethod = paymentMethodSchema.parse(method);
  validateProofFile(file);

  let webp: Buffer;
  try {
    webp = await convertProofToWebp(Buffer.from(await file.arrayBuffer()));
  } catch {
    throw new ServiceError("File bukan gambar yang valid.");
  }

  let writtenPath: string | null = null;
  try {
    await db.transaction(async (tx) => {
      const [order] = await tx.select().from(tbOrder).where(eq(tbOrder.orderId, orderId)).for("update");
      if (!order) throw new ServiceError("Order tidak ditemukan.");
      if (order.orderStatus !== "pending_payment") throw new ServiceError("Order ini tidak sedang menunggu pembayaran.");
      if (Number(order.totalPrice) <= 0) throw new ServiceError("Total order masih Rp0.");
      const [existing] = await tx
        .select({ id: tbPayment.paymentId })
        .from(tbPayment)
        .where(eq(tbPayment.orderId, orderId))
        .limit(1);
      if (existing) throw new ServiceError("Order ini sudah punya pembayaran.");

      const [year, month] = formatDateData(new Date()).split("-");
      const relativePath = `${year}/${month}/${order.orderCode}-${randomOrderSuffix(6)}.webp`;
      await writeProofFile(relativePath, webp);
      writtenPath = relativePath;

      await tx.insert(tbPayment).values({
        orderId,
        paymentMethod,
        amount: order.totalPrice, // bayar penuh
        proofPath: relativePath,
        uploadedBy: adminId,
      });
    });
  } catch (err) {
    if (writtenPath) await deleteProofFile(writtenPath); // transaksi batal -> buang file
    throw toServiceError(err, { duplicate: "Order ini sudah punya pembayaran." });
  }
}

/** Ambil file bukti untuk route admin. */
export async function getProofFile(paymentId: number) {
  const [payment] = await db
    .select({ proofPath: tbPayment.proofPath, proofDeletedAt: tbPayment.proofDeletedAt })
    .from(tbPayment)
    .where(eq(tbPayment.paymentId, paymentId))
    .limit(1);
  if (!payment) return { status: "not_found" as const };
  if (!payment.proofPath) return { status: "deleted" as const, deletedAt: payment.proofDeletedAt };
  const data = await readProofFile(payment.proofPath);
  return data ? { status: "ok" as const, data } : { status: "missing" as const };
}
