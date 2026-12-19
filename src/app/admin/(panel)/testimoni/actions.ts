"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { adminAction } from "@/server/action";
import { deleteTestimonial, setTestimonialPublished } from "@/server/services/testimonial";

const idSchema = z.number().int().positive();

export async function setTestimonialPublishedAction(testimonialId: number, published: boolean): Promise<ActionResult> {
  return adminAction(async () => {
    const value = z.boolean().parse(published);
    await setTestimonialPublished(idSchema.parse(testimonialId), value);
    revalidatePath("/admin/testimoni");
    revalidatePath("/");
    return { ok: true, message: value ? "Testimoni ditampilkan di pricelist." : "Testimoni disembunyikan." };
  });
}

export async function deleteTestimonialAction(testimonialId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await deleteTestimonial(idSchema.parse(testimonialId));
    revalidatePath("/admin/testimoni");
    revalidatePath("/");
    return { ok: true, message: "Testimoni dihapus." };
  });
}
