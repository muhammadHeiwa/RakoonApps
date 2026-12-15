"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { BroadcastInput, OpenTicketInput } from "@/lib/validation/ticket";
import { adminAction } from "@/server/action";
import { broadcastToTickets, closeTicket, openTicket } from "@/server/services/ticket";

/** Aksi tiket Discord. Pesan admin tidak pernah di-log atau disimpan. */

const idSchema = z.number().int().positive();

const revalidateOrder = (orderId: number) => revalidatePath(`/admin/orders/${orderId}`);

export async function openTicketAction(orderAccountId: number, input: OpenTicketInput): Promise<ActionResult<{ warning?: string }>> {
  return adminAction(async () => {
    const result = await openTicket(idSchema.parse(orderAccountId), input);
    revalidateOrder(result.orderId);
    return { ok: true, message: result.warning ?? "Tiket Discord dibuat.", data: { warning: result.warning } };
  });
}

export async function closeTicketAction(orderAccountId: number): Promise<ActionResult> {
  return adminAction(async () => {
    const result = await closeTicket(idSchema.parse(orderAccountId));
    revalidateOrder(result.orderId);
    return { ok: true, message: result.warning ?? "Tiket ditutup dan channel dihapus." };
  });
}

export async function broadcastAction(orderId: number, input: BroadcastInput): Promise<ActionResult<{ warning?: string }>> {
  return adminAction(async () => {
    const result = await broadcastToTickets(idSchema.parse(orderId), input);
    if (result.sent.length === 0) {
      return { ok: false, error: `Pesan gagal dikirim: ${result.failed.map((f) => `${f.accountLabel} (${f.error})`).join("; ")}` };
    }
    const warning = result.failed.length
      ? `Terkirim ke ${result.sent.join(", ")}. Gagal: ${result.failed.map((f) => `${f.accountLabel} (${f.error})`).join("; ")}`
      : undefined;
    return { ok: true, message: warning ?? `Pesan terkirim ke ${result.sent.length} tiket.`, data: { warning } };
  });
}
