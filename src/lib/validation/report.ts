/**
 * Filter laporan Excel (khusus owner). Dipakai halaman /admin/laporan dan Route Handler unduhan.
 * Tanggal berlaku pada tanggal pesan (Asia/Jakarta); pendapatan memakai tanggal bayar.
 */
import { z } from "zod";
import { ORDER_STATUSES } from "@/lib/constants";
import { daysBetweenInclusive } from "@/lib/progress";

/** Batas rentang supaya ukuran file dan beban query terkendali. */
export const REPORT_MAX_DAYS = 366;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dateField = (label: string) =>
  z
    .string({ error: `${label} wajib diisi.` })
    .trim()
    .regex(DATE_RE, `${label} harus berformat yyyy-MM-dd.`)
    .refine((v) => {
      // Tanggal yang tidak ada (mis. 2026-02-30) ditolak, bukan digulirkan ke bulan berikutnya.
      const date = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
    }, `${label} tidak valid.`);

export const reportFilterSchema = z
  .object({
    from: dateField("Tanggal mulai"),
    to: dateField("Tanggal akhir"),
    statuses: z
      .array(z.enum(ORDER_STATUSES, { error: "Status pesanan tidak dikenal." }))
      .min(1, "Pilih minimal satu status pesanan.")
      .transform((list) => ORDER_STATUSES.filter((status) => list.includes(status))),
  })
  .superRefine((value, ctx) => {
    if (value.from > value.to) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "Tanggal akhir tidak boleh sebelum tanggal mulai." });
    } else if (daysBetweenInclusive(value.from, value.to) > REPORT_MAX_DAYS) {
      ctx.addIssue({ code: "custom", path: ["to"], message: `Rentang maksimal ${REPORT_MAX_DAYS} hari.` });
    }
  });

export type ReportFilterInput = z.input<typeof reportFilterSchema>;
export type ReportFilter = z.output<typeof reportFilterSchema>;
