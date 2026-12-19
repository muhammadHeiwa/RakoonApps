import { z } from "zod";
import { TESTIMONIAL_STAGES } from "@/lib/constants";
import { TESTIMONIAL_COMMENT_MAX, TESTIMONIAL_NAME_MAX } from "@/lib/testimonial";
import { orderCheckSchema } from "./order-check";

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .nullish()
    .transform((value) => value || null);

/** Testimoni dari Cek pesanan. Kode order dan UID game utama harus cocok, sama seperti cek pesanan. */
export const testimonialSchema = orderCheckSchema.extend({
  stage: z.enum(TESTIMONIAL_STAGES, { error: "Jenis testimoni tidak valid." }),
  rating: z
    .number({ error: "Pilih rating 1 sampai 5 bintang." })
    .int("Pilih rating 1 sampai 5 bintang.")
    .min(1, "Pilih rating 1 sampai 5 bintang.")
    .max(5, "Pilih rating 1 sampai 5 bintang."),
  comment: optionalText("Komentar", TESTIMONIAL_COMMENT_MAX),
  displayName: optionalText("Nama tampilan", TESTIMONIAL_NAME_MAX),
});

export type TestimonialInput = z.input<typeof testimonialSchema>;
