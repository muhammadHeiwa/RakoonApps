"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { CustomerUidInput } from "@/lib/validation/order";
import { adminAction } from "@/server/action";
import { updateCustomerUid } from "@/server/services/customer";

export async function updateCustomerUidAction(customerId: number, input: CustomerUidInput): Promise<ActionResult> {
  return adminAction(async () => {
    await updateCustomerUid(z.number().int().positive().parse(customerId), input);
    revalidatePath("/admin/master/customers");
    revalidatePath("/admin/orders", "layout");
    return { ok: true, message: "UID game diperbarui." };
  });
}
