import { z } from "zod";
import { PROGRESS_STATUSES } from "@/lib/constants";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const logDateSchema = z
  .string()
  .regex(DATE_RE, "Tanggal tidak valid.")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, "Tanggal tidak valid.");

/** Satu log progres harian. Catatan tidak boleh berisi kredensial akun (lihat CLAUDE.md). */
export const progressLogSchema = z.object({
  logDate: logDateSchema,
  progressStatus: z.enum(PROGRESS_STATUSES, { error: "Pilih status." }),
  notes: z
    .string()
    .trim()
    .max(255, "Catatan maksimal 255 karakter.")
    .transform((value) => (value === "" ? null : value)),
});

export type ProgressLogInput = z.input<typeof progressLogSchema>;
export type ProgressLogValues = z.output<typeof progressLogSchema>;

export const progressDateSchema = logDateSchema;
