"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { DETAIL_STATUS_META, type DetailStatus } from "@/lib/status";
import type { ProgressLogInput } from "@/lib/validation/progress";
import { adminAction } from "@/server/action";
import { deleteProgressLog, saveProgressLog } from "@/server/services/progress";

const idSchema = z.number().int().positive();

function revalidateProgress(orderDetailId: number, orderId: number) {
  revalidatePath("/admin/progress");
  revalidatePath(`/admin/progress/${orderDetailId}`);
  revalidatePath(`/admin/orders/${orderId}`);
}

const statusNote = (status: DetailStatus) =>
  status === "completed" ? ` Semua hari sudah dicatat, item menjadi ${DETAIL_STATUS_META.completed.label}.` : "";

export async function saveProgressLogAction(
  orderDetailId: number,
  input: ProgressLogInput,
): Promise<ActionResult<{ detailStatus: DetailStatus }>> {
  return adminAction(async () => {
    const id = idSchema.parse(orderDetailId);
    const result = await saveProgressLog(id, input);
    revalidateProgress(id, result.orderId);
    return { ok: true, message: `Log tersimpan.${statusNote(result.detailStatus)}`, data: { detailStatus: result.detailStatus } };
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
