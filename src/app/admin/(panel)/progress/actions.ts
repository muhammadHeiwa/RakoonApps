"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { DETAIL_STATUS_META, type DetailStatus } from "@/lib/status";
import type { ProgressLogInput } from "@/lib/validation/progress";
import { ticketMessageSchema, type TicketMessageInput } from "@/lib/validation/ticket";
import { adminAction } from "@/server/action";
import { ServiceError } from "@/server/services/errors";
import { deleteProgressLog, saveProgressLog } from "@/server/services/progress";
import { sendToItemTicket } from "@/server/services/ticket";

const idSchema = z.number().int().positive();

function revalidateProgress(orderDetailId: number, orderId: number) {
  revalidatePath("/admin/progress");
  revalidatePath(`/admin/progress/${orderDetailId}`);
  revalidatePath(`/admin/orders/${orderId}`);
}

const statusNote = (status: DetailStatus, tracking: "daily" | "weekly" | "none") =>
  status === "completed"
    ? ` ${tracking === "weekly" ? "Semua minggu selesai" : "Semua hari sudah dicatat"}, item menjadi ${DETAIL_STATUS_META.completed.label}.`
    : "";

/**
 * Simpan log; bila `discord` diisi, kirim juga pesan tulisan admin ke tiket akun item.
 * Gagal kirim ke Discord tidak membatalkan log (dikembalikan sebagai peringatan).
 */
export async function saveProgressLogAction(
  orderDetailId: number,
  input: ProgressLogInput,
  discord?: TicketMessageInput,
): Promise<ActionResult<{ detailStatus: DetailStatus; warning?: string }>> {
  return adminAction<{ detailStatus: DetailStatus; warning?: string }>(async (admin) => {
    const id = idSchema.parse(orderDetailId);
    const ticketMessage = discord ? ticketMessageSchema.parse(discord) : null; // validasi dulu sebelum menyimpan
    const result = await saveProgressLog(id, input, admin.adminId);
    revalidateProgress(id, result.orderId);
    const message = `Log tersimpan.${statusNote(result.detailStatus, result.tracking)}`;

    if (!ticketMessage) return { ok: true, message, data: { detailStatus: result.detailStatus } };
    try {
      await sendToItemTicket(id, ticketMessage);
      return { ok: true, message: `${message} Pesan terkirim ke tiket Discord.`, data: { detailStatus: result.detailStatus } };
    } catch (err) {
      const warning = `${message} Tetapi pesan Discord gagal dikirim: ${err instanceof ServiceError ? err.message : "kesalahan tidak terduga."}`;
      return { ok: true, message: warning, data: { detailStatus: result.detailStatus, warning } };
    }
  });
}

export async function deleteProgressLogAction(orderDetailId: number, logDate: string): Promise<ActionResult> {
  return adminAction(async () => {
    const id = idSchema.parse(orderDetailId);
    const result = await deleteProgressLog(id, logDate);
    revalidateProgress(id, result.orderId);
    return { ok: true, message: "Log dihapus." };
  });
}
