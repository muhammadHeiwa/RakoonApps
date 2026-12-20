"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { DetailStatus, OrderStatus } from "@/lib/status";
import { ORDER_STATUS_META } from "@/lib/status";
import type {
  AccountInput,
  AddOrderItemInput,
  CreateOrderInput,
  OrderInfoInput,
} from "@/lib/validation/order";
import { gameUidSchema } from "@/lib/game-uid";
import { adminAction } from "@/server/action";
import { findCustomerByUid, type CustomerSummary } from "@/server/services/customer";
import {
  addOrderAccount,
  addOrderItem,
  changeOrderStatus,
  createOrder,
  deleteOrderAccount,
  removeOrderItem,
  updateOrderAccount,
  updateOrderInfo,
  updateOrderItem,
} from "@/server/services/order";
import { recordPayment } from "@/server/services/payment";
import { approveSubmission, rejectSubmission } from "@/server/services/payment-submission";

const idSchema = z.number().int().positive();

function revalidateOrder(orderId?: number) {
  revalidatePath("/admin/orders");
  if (orderId) revalidatePath(`/admin/orders/${orderId}`);
}

export async function findCustomerAction(gameUid: string): Promise<ActionResult<CustomerSummary | null>> {
  return adminAction(async () => {
    const parsed = gameUidSchema.safeParse(gameUid);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "UID game tidak valid." };
    return { ok: true, data: await findCustomerByUid(parsed.data) };
  });
}

export async function createOrderAction(
  input: CreateOrderInput,
): Promise<ActionResult<{ orderId: number; orderCode: string }>> {
  return adminAction(async (admin) => {
    const result = await createOrder(admin.adminId, input);
    revalidateOrder();
    return { ok: true, message: `Order ${result.orderCode} dibuat.`, data: result };
  });
}

export async function updateOrderInfoAction(orderId: number, input: OrderInfoInput): Promise<ActionResult> {
  return adminAction(async () => {
    await updateOrderInfo(idSchema.parse(orderId), input);
    revalidateOrder(orderId);
    return { ok: true, message: "Info order diperbarui." };
  });
}

export async function changeOrderStatusAction(orderId: number, status: OrderStatus): Promise<ActionResult> {
  return adminAction(async () => {
    await changeOrderStatus(idSchema.parse(orderId), status);
    revalidateOrder(orderId);
    return { ok: true, message: `Status menjadi ${ORDER_STATUS_META[status]?.label ?? status}.` };
  });
}

// akun ---------------------------------------------------------------
export async function addAccountAction(orderId: number, input: AccountInput): Promise<ActionResult> {
  return adminAction(async () => {
    await addOrderAccount(idSchema.parse(orderId), input);
    revalidateOrder(orderId);
    return { ok: true, message: "Akun ditambahkan." };
  });
}

export async function updateAccountAction(
  orderId: number,
  orderAccountId: number,
  input: AccountInput,
): Promise<ActionResult> {
  return adminAction(async () => {
    await updateOrderAccount(idSchema.parse(orderAccountId), input);
    revalidateOrder(orderId);
    return { ok: true, message: "Akun diperbarui." };
  });
}

export async function deleteAccountAction(orderAccountId: number): Promise<ActionResult> {
  return adminAction(async () => {
    const orderId = await deleteOrderAccount(idSchema.parse(orderAccountId));
    revalidateOrder(orderId);
    return { ok: true, message: "Akun dan itemnya dihapus." };
  });
}

// item ---------------------------------------------------------------
export async function addItemAction(orderId: number, input: AddOrderItemInput): Promise<ActionResult> {
  return adminAction(async () => {
    await addOrderItem(idSchema.parse(orderId), input);
    revalidateOrder(orderId);
    return { ok: true, message: "Item ditambahkan." };
  });
}

export async function removeItemAction(orderDetailId: number): Promise<ActionResult> {
  return adminAction(async () => {
    const orderId = await removeOrderItem(idSchema.parse(orderDetailId));
    revalidateOrder(orderId);
    return { ok: true, message: "Item dihapus." };
  });
}

export async function updateItemAction(
  orderDetailId: number,
  input: { detailStatus: DetailStatus; startDate: string },
): Promise<ActionResult> {
  return adminAction(async () => {
    const orderId = await updateOrderItem(idSchema.parse(orderDetailId), {
      detailStatus: input.detailStatus,
      startDate: input.startDate || null,
    });
    revalidateOrder(orderId);
    return { ok: true, message: "Item diperbarui." };
  });
}

// pembayaran ---------------------------------------------------------
export async function approvePaymentAction(submissionId: number, tip: string): Promise<ActionResult> {
  return adminAction(async (admin) => {
    const orderId = await approveSubmission(idSchema.parse(submissionId), admin.adminId, z.string().max(20).parse(tip));
    revalidateOrder(orderId);
    return { ok: true, message: "Pembayaran dikonfirmasi. Order menjadi Lunas." };
  });
}

export async function rejectPaymentAction(submissionId: number, reason: string): Promise<ActionResult> {
  return adminAction(async (admin) => {
    const orderId = await rejectSubmission(idSchema.parse(submissionId), admin.adminId, reason);
    revalidateOrder(orderId);
    return { ok: true, message: "Bukti ditolak. Pelanggan bisa mengirim ulang." };
  });
}

export async function recordPaymentAction(orderId: number, formData: FormData): Promise<ActionResult> {
  return adminAction(async (admin) => {
    await recordPayment(
      idSchema.parse(orderId),
      admin.adminId,
      formData.get("paymentMethod"),
      formData.get("proof"),
      String(formData.get("tip") ?? "").slice(0, 20),
    );
    revalidateOrder(orderId);
    return { ok: true, message: "Pembayaran dicatat. Order menjadi Lunas." };
  });
}
