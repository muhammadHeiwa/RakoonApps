import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { formatDateTimeData, formatRupiah } from "@/lib/format";
import type { PublicPaymentState } from "@/lib/self-order";
import { transferTotal } from "@/lib/tip";
import { adminTipSchema, paymentProofSchema, rejectReasonSchema, type PaymentProofInput } from "@/lib/validation/order";
import { db, type Tx } from "@/server/db";
import { tbAdmin, tbCustomer, tbOrder, tbPayment, tbPaymentSubmission } from "@/server/db/schema";
import { deleteProofFile, readProofFile, writeProofFile } from "@/server/proof-storage";
import { ServiceError, toServiceError } from "./errors";
import { newProofPath, proofToWebp, validateProofFile } from "./payment";

/**
 * Bukti pembayaran dari pelanggan (QR DANA). Pelanggan mengirim -> `pending` -> admin
 * mengonfirmasi (tb_payment dibuat, order Lunas lewat trigger) atau menolak (bisa kirim ulang).
 * Satu order paling banyak punya satu pengajuan `pending`; dijaga dengan lock baris order.
 */
const MAX_SUBMISSIONS_PER_ORDER = 10;

/** Dilempar bila kode order + UID tidak cocok (dihitung rate limit). */
export class OrderNotFoundError extends ServiceError {
  constructor() {
    super("Pesanan tidak ditemukan. Periksa kembali kode order dan UID game utama.");
  }
}

export async function submitPaymentProof(input: PaymentProofInput, file: unknown): Promise<void> {
  const data = paymentProofSchema.parse(input);
  const [target] = await db
    .select({ orderId: tbOrder.orderId })
    .from(tbOrder)
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .where(and(eq(tbOrder.orderCode, data.orderCode), eq(tbCustomer.gameUid, data.gameUid)))
    .limit(1);
  if (!target) throw new OrderNotFoundError();

  validateProofFile(file);
  const webp = await proofToWebp(file);

  let writtenPath: string | null = null;
  try {
    await db.transaction(async (tx) => {
      const [order] = await tx.select().from(tbOrder).where(eq(tbOrder.orderId, target.orderId)).for("update");
      if (!order || order.orderStatus !== "pending_payment") {
        throw new ServiceError("Pesanan ini tidak sedang menunggu pembayaran.");
      }
      if (Number(order.totalPrice) <= 0) throw new ServiceError("Total pesanan belum ditentukan admin.");
      const expected = transferTotal(order.totalPrice, data.tip);
      if (Number(data.amount) !== expected) {
        throw new ServiceError(
          `Nominal harus ${formatRupiah(expected)} (total pesanan ${formatRupiah(order.totalPrice)} + tip ${formatRupiah(data.tip)}). Bila uang yang ditransfer berbeda, hubungi admin di Discord.`,
        );
      }
      if (await hasPendingSubmission(tx, order.orderId)) {
        throw new ServiceError("Bukti sebelumnya masih diperiksa admin.");
      }
      const [{ value: total } = { value: 0 }] = await tx
        .select({ value: count() })
        .from(tbPaymentSubmission)
        .where(eq(tbPaymentSubmission.orderId, order.orderId));
      if (total >= MAX_SUBMISSIONS_PER_ORDER) {
        throw new ServiceError("Bukti sudah terlalu sering dikirim. Hubungi admin di Discord.");
      }

      const proofPath = newProofPath(order.orderCode);
      await writeProofFile(proofPath, webp);
      writtenPath = proofPath;
      await tx.insert(tbPaymentSubmission).values({
        orderId: order.orderId,
        amount: data.amount,
        tipAmount: String(data.tip),
        proofPath,
        submittedAt: formatDateTimeData(new Date()),
      });
    });
  } catch (err) {
    if (writtenPath) await deleteProofFile(writtenPath); // transaksi batal -> buang file
    throw toServiceError(err);
  }
}

export async function hasPendingSubmission(tx: Tx, orderId: number): Promise<boolean> {
  const [row] = await tx
    .select({ id: tbPaymentSubmission.submissionId })
    .from(tbPaymentSubmission)
    .where(and(eq(tbPaymentSubmission.orderId, orderId), eq(tbPaymentSubmission.submissionStatus, "pending")))
    .limit(1);
  return row !== undefined;
}

/** Order dibatalkan: pengajuan yang masih menunggu ikut ditutup. */
export async function closePendingSubmissions(tx: Tx, orderId: number): Promise<void> {
  await tx
    .update(tbPaymentSubmission)
    .set({ submissionStatus: "rejected", rejectReason: "Pesanan dibatalkan.", reviewedAt: formatDateTimeData(new Date()) })
    .where(and(eq(tbPaymentSubmission.orderId, orderId), eq(tbPaymentSubmission.submissionStatus, "pending")));
}

/** Kunci order lalu pengajuannya; keduanya harus masih menunggu. */
async function lockPending(tx: Tx, submissionId: number) {
  const [found] = await tx
    .select({ orderId: tbPaymentSubmission.orderId })
    .from(tbPaymentSubmission)
    .where(eq(tbPaymentSubmission.submissionId, submissionId))
    .limit(1);
  if (!found) throw new ServiceError("Bukti pembayaran tidak ditemukan.");
  const [order] = await tx.select().from(tbOrder).where(eq(tbOrder.orderId, found.orderId)).for("update");
  const [submission] = await tx
    .select()
    .from(tbPaymentSubmission)
    .where(eq(tbPaymentSubmission.submissionId, submissionId))
    .for("update");
  if (!order || !submission || submission.submissionStatus !== "pending") {
    throw new ServiceError("Bukti ini sudah diperiksa.");
  }
  if (order.orderStatus !== "pending_payment") throw new ServiceError("Order ini tidak sedang menunggu pembayaran.");
  return { order, submission };
}

/**
 * Admin sudah memastikan uang masuk. Nominal tb_payment = total order (bayar penuh);
 * nominal yang diketik pelanggan tetap tersimpan di pengajuan. Status Lunas dari trigger DB.
 * `tip` = koreksi admin sesuai uang yang masuk; tanpa koreksi memakai tip dari pelanggan.
 */
export async function approveSubmission(submissionId: number, adminId: number, tip?: string): Promise<number> {
  const correctedTip = tip === undefined ? null : adminTipSchema.parse(tip);
  try {
    return await db.transaction(async (tx) => {
      const { order, submission } = await lockPending(tx, submissionId);
      await tx.insert(tbPayment).values({
        orderId: order.orderId,
        paymentMethod: "qris",
        amount: order.totalPrice,
        tipAmount: correctedTip === null ? submission.tipAmount : String(correctedTip),
        proofPath: submission.proofPath,
        paymentDate: submission.submittedAt,
        uploadedBy: adminId,
      });
      // File bukti kini milik tb_payment (satu pemilik, supaya retensi tidak dobel).
      await tx
        .update(tbPaymentSubmission)
        .set({
          submissionStatus: "approved",
          proofPath: null,
          reviewedBy: adminId,
          reviewedAt: formatDateTimeData(new Date()),
        })
        .where(eq(tbPaymentSubmission.submissionId, submissionId));
      return order.orderId;
    });
  } catch (err) {
    throw toServiceError(err, { duplicate: "Order ini sudah punya pembayaran." });
  }
}

export async function rejectSubmission(submissionId: number, adminId: number, reason: string): Promise<number> {
  const rejectReason = rejectReasonSchema.parse(reason);
  return db.transaction(async (tx) => {
    const { order } = await lockPending(tx, submissionId);
    await tx
      .update(tbPaymentSubmission)
      .set({
        submissionStatus: "rejected",
        rejectReason,
        reviewedBy: adminId,
        reviewedAt: formatDateTimeData(new Date()),
      })
      .where(eq(tbPaymentSubmission.submissionId, submissionId));
    return order.orderId;
  });
}

export async function listSubmissions(orderId: number) {
  return db
    .select({
      submissionId: tbPaymentSubmission.submissionId,
      amount: tbPaymentSubmission.amount,
      tipAmount: tbPaymentSubmission.tipAmount,
      status: tbPaymentSubmission.submissionStatus,
      hasProof: tbPaymentSubmission.proofPath,
      rejectReason: tbPaymentSubmission.rejectReason,
      submittedAt: tbPaymentSubmission.submittedAt,
      reviewedAt: tbPaymentSubmission.reviewedAt,
      reviewedByName: tbAdmin.adminName,
    })
    .from(tbPaymentSubmission)
    .leftJoin(tbAdmin, eq(tbAdmin.adminId, tbPaymentSubmission.reviewedBy))
    .where(eq(tbPaymentSubmission.orderId, orderId))
    .orderBy(desc(tbPaymentSubmission.submissionId))
    .then((rows) => rows.map((row) => ({ ...row, hasProof: row.hasProof !== null })));
}
export type PaymentSubmission = Awaited<ReturnType<typeof listSubmissions>>[number];

/** Status pembayaran untuk halaman publik (hanya dipanggil setelah kode + UID cocok). */
export async function getPublicPaymentState(orderId: number): Promise<PublicPaymentState> {
  const [latest] = await db
    .select({ status: tbPaymentSubmission.submissionStatus, reason: tbPaymentSubmission.rejectReason })
    .from(tbPaymentSubmission)
    .where(eq(tbPaymentSubmission.orderId, orderId))
    .orderBy(desc(tbPaymentSubmission.submissionId))
    .limit(1);
  if (latest?.status === "pending") return { status: "review" };
  if (latest?.status === "rejected") return { status: "rejected", reason: latest.reason };
  return { status: "unpaid" };
}

/** File bukti pengajuan untuk route admin; null bila tidak ada. */
export async function getSubmissionProof(submissionId: number): Promise<Buffer | null> {
  const [row] = await db
    .select({ proofPath: tbPaymentSubmission.proofPath })
    .from(tbPaymentSubmission)
    .where(eq(tbPaymentSubmission.submissionId, submissionId))
    .limit(1);
  return row?.proofPath ? readProofFile(row.proofPath) : null;
}
