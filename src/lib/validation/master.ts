/**
 * Validasi zod master data. Dipakai di form (client) dan WAJIB di-parse ulang di server.
 * Input form berbentuk string/boolean; output sudah bertipe siap simpan.
 */
import { z } from "zod";
import { PROGRESS_TRACKINGS, SERVICE_TYPES, type ProgressTracking, type ServiceType, type Unit } from "@/lib/constants";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const HOURS_RE = /^\d{1,4}(\.\d{1,2})?$/;

const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} maksimal ${max} karakter.`);

const dateString = (label: string) =>
  z
    .string()
    .trim()
    .regex(DATE_RE, `${label} harus berformat yyyy-MM-dd.`)
    .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), `${label} tidak valid.`);

const optionalDate = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(dateString(label).nullable());

const id = z.coerce.number().int().positive();
const optionalId = z
  .union([z.string(), z.number(), z.null()])
  .transform((v) => (v === "" || v === null ? null : Number(v)))
  .pipe(z.number().int().positive().nullable());

// ------------------------------------------------------------------ game & patch
export const gameSchema = z.object({
  gameCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Kode game 2–10 huruf/angka, mis. HSR."),
  gameName: requiredText("Nama game", 100),
});
export type GameInput = z.input<typeof gameSchema>;

export const PATCH_VERSION_RE = /^\d{1,3}(\.\d{1,3}){1,2}$/;

export const patchSchema = z
  .object({
    version: z.string().trim().regex(PATCH_VERSION_RE, "Versi berformat angka, mis. 4.8."),
    startDate: dateString("Tanggal mulai"),
    endDate: optionalDate("Tanggal selesai"),
  })
  .refine((v) => v.endDate === null || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  });
export type PatchInput = z.input<typeof patchSchema>;

// ------------------------------------------------------------------ kategori
export const categorySchema = z.object({
  categoryName: requiredText("Nama kategori", 100),
  parentId: optionalId,
});
export type CategoryInput = z.input<typeof categorySchema>;

// ------------------------------------------------------------------ produk
/** Untuk saat ini unit mengikuti tipe layanan: duration = per hari, lainnya = per item. */
export function unitForServiceType(serviceType: ServiceType): Unit {
  return serviceType === "duration" ? "day" : "item";
}

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  one_time: "Sekali jalan",
  duration: "Durasi (per hari)",
  package: "Paket",
};

/**
 * Pelacakan progres yang boleh dipilih per tipe layanan; pilihan pertama = bawaan.
 * Durasi selalu harian; paket tidak dilacak (isinya dilacak sendiri-sendiri);
 * sekali jalan boleh mingguan (mis. Weekly Commission x4).
 */
export const TRACKING_OPTIONS: Record<ServiceType, ProgressTracking[]> = {
  duration: ["daily"],
  one_time: ["none", "weekly"],
  package: ["none"],
};

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "";
  } catch {
    return false;
  }
}

export const productSchema = z
  .object({
    categoryId: id,
    patchId: optionalId,
    productName: requiredText("Nama produk", 150),
    serviceType: z.enum(SERVICE_TYPES),
    /** Opsional: kosong = bawaan untuk tipe layanan (lihat TRACKING_OPTIONS). */
    progressTracking: z.enum(PROGRESS_TRACKINGS).optional(),
    isManualPrice: z.boolean(),
    price: z.string().trim(),
    minQty: z.coerce
      .number({ error: "Minimal qty harus angka." })
      .int("Minimal qty harus bilangan bulat.")
      .min(1, "Minimal qty paling kecil 1.")
      .max(65535),
    estimatedHours: z
      .string()
      .trim()
      .refine((v) => v === "" || HOURS_RE.test(v), "Estimasi jam berupa angka, maks 2 desimal."),
    description: z.string().trim().max(5000, "Deskripsi maksimal 5000 karakter."),
    /** Opsional; hanya https supaya gambar aman ditampilkan di halaman publik. */
    imageUrl: z
      .string()
      .trim()
      .max(500, "URL gambar maksimal 500 karakter.")
      .refine((v) => v === "" || isHttpsUrl(v), "URL gambar harus diawali https://, mis. https://contoh.com/gambar.webp."),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.progressTracking && !TRACKING_OPTIONS[v.serviceType].includes(v.progressTracking)) {
      ctx.addIssue({
        code: "custom",
        path: ["progressTracking"],
        message: "Pelacakan progres ini tidak cocok dengan tipe layanan produk.",
      });
    }
    if (!v.isManualPrice) {
      if (v.price === "") {
        ctx.addIssue({ code: "custom", path: ["price"], message: "Harga wajib diisi (atau centang harga manual)." });
      } else if (!MONEY_RE.test(v.price) || Number(v.price) <= 0) {
        ctx.addIssue({ code: "custom", path: ["price"], message: "Harga berupa angka lebih dari 0, tanpa titik ribuan." });
      }
    }
  })
  .transform((v) => ({
    categoryId: v.categoryId,
    patchId: v.patchId,
    productName: v.productName,
    serviceType: v.serviceType,
    unit: unitForServiceType(v.serviceType),
    progressTracking: v.progressTracking ?? TRACKING_OPTIONS[v.serviceType][0]!,
    isManualPrice: v.isManualPrice ? 1 : 0,
    price: v.isManualPrice ? null : v.price,
    minQty: v.minQty,
    estimatedHours: v.estimatedHours === "" ? null : v.estimatedHours,
    description: v.description === "" ? null : v.description,
    imageUrl: v.imageUrl === "" ? null : v.imageUrl,
    isActive: v.isActive ? 1 : 0,
  }));
export type ProductInput = z.input<typeof productSchema>;
export type ProductData = z.output<typeof productSchema>;

// ------------------------------------------------------------------ isi paket
export const packageItemSchema = z.object({
  itemProductId: id,
  qty: z.coerce
    .number({ error: "Qty harus angka." })
    .int("Qty harus bilangan bulat.")
    .min(1, "Qty minimal 1.")
    .max(65535),
});
export type PackageItemInput = z.input<typeof packageItemSchema>;

// ------------------------------------------------------------------ urutan produk
/** Urutan baru seluruh produk di satu kategori (id dari atas ke bawah). */
export const reorderProductsSchema = z.object({
  categoryId: id,
  productIds: z
    .array(id)
    .min(1, "Tidak ada produk untuk diurutkan.")
    .max(1000)
    .refine((ids) => new Set(ids).size === ids.length, "Produk tidak boleh dobel."),
});
export type ReorderProductsInput = z.input<typeof reorderProductsSchema>;

// ------------------------------------------------------------------ rolling patch
export const rollingPatchSchema = z.object({
  oldPatchId: id,
  newVersion: z.string().trim().regex(PATCH_VERSION_RE, "Versi berformat angka, mis. 4.9."),
  startDate: dateString("Tanggal mulai"),
  items: z
    .array(
      z.object({
        productId: id,
        productName: requiredText("Nama produk", 150),
        price: z
          .string()
          .trim()
          .nullable()
          .refine((v) => v === null || (MONEY_RE.test(v) && Number(v) > 0), "Harga berupa angka lebih dari 0."),
      }),
    )
    .max(1000),
});
export type RollingPatchInput = z.input<typeof rollingPatchSchema>;
export type RollingPatchData = z.output<typeof rollingPatchSchema>;
