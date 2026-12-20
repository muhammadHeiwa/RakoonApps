/**
 * Validasi zod untuk input order & pembayaran. Dipakai di form (client) dan WAJIB
 * di-parse ulang di server. Aturan yang bergantung pada data produk (harga manual,
 * min qty, paket) dicek di service order.
 */
import { z } from "zod";
import { DETAIL_STATUSES, ORDER_STATUSES, PAYMENT_METHODS } from "@/lib/constants";
import { gameUidSchema } from "@/lib/game-uid";
import { MAX_SIM_QTY } from "@/lib/simulator";
import { isValidTiktok, normalizeTiktok } from "@/lib/tiktok";
import { orderCodeSchema } from "@/lib/validation/order-check";
import { isValidCustomerTip, TIP_RULE } from "@/lib/tip";

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_LOCAL_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?$/;

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((v) => (v === "" ? null : v));

const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} maksimal ${max} karakter.`);

const id = z.coerce.number({ error: "Wajib dipilih." }).int().positive("Wajib dipilih.");

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || DATE_RE.test(v), "Tanggal harus berformat yyyy-MM-dd.")
  .transform((v) => (v === "" ? null : v));

/** Input `datetime-local` ("2026-12-20T22:00") -> "2026-12-20 22:00:00" (jam Jakarta). */
export const optionalDateTimeLocal = z
  .string()
  .trim()
  .refine((v) => v === "" || DATETIME_LOCAL_RE.test(v), "Format tanggal/jam tidak valid.")
  .transform((v) => {
    const match = DATETIME_LOCAL_RE.exec(v);
    return match ? `${match[1]} ${match[2]}:00` : null;
  });

/** Username TikTok opsional: dinormalisasi (tanpa "@"/spasi, huruf kecil); kosong -> null. */
export const tiktokSchema = z
  .string()
  .transform(normalizeTiktok)
  .refine((v) => v === "" || isValidTiktok(v), "Username TikTok hanya huruf, angka, titik, dan garis bawah (maks. 50).")
  .transform((v) => (v === "" ? null : v));

// ------------------------------------------------------------------ pelanggan
/**
 * Identitas pelanggan = UID game utama. UID tiap akun di order diisi terpisah (accountSchema).
 * Akun Discord disimpan per order (lihat discordAccountFields).
 */
export const customerSchema = z.object({
  gameUid: gameUidSchema,
  customerName: requiredText("Nama pelanggan", 100),
  tiktokUsername: tiktokSchema.optional().transform((v) => v ?? null),
});
export type CustomerInput = z.input<typeof customerSchema>;

export const customerUidSchema = customerSchema.pick({ gameUid: true });
export type CustomerUidInput = z.input<typeof customerUidSchema>;

// ------------------------------------------------------------------ akun Discord order
export const DISCORD_USER_ID_RE = /^\d{17,20}$/;

/**
 * Akun Discord milik satu order (dipakai semua tiket akun game-nya). Opsional saat
 * simpan order, tetapi wajib sebelum tiket bisa dibuat.
 */
const discordAccountFields = {
  discordUserId: z
    .string()
    .trim()
    .refine((v) => v === "" || DISCORD_USER_ID_RE.test(v), "Discord User ID berupa 17–20 digit angka.")
    .transform((v) => (v === "" ? null : v)),
  discordUsername: optionalText("Username Discord", 50),
};

// ------------------------------------------------------------------ akun game
export const accountSchema = z.object({
  accountLabel: requiredText("Label akun", 50),
  gameUid: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[A-Za-z0-9-]{1,20}$/.test(v), "UID maksimal 20 huruf/angka.")
    .transform((v) => (v === "" ? null : v)),
  gameServer: optionalText("Server", 20),
});
export type AccountInput = z.input<typeof accountSchema>;

// ------------------------------------------------------------------ item
const itemFields = {
  productId: id,
  qty: z.coerce
    .number({ error: "Qty harus angka." })
    .int("Qty harus bilangan bulat.")
    .min(1, "Qty minimal 1.")
    .max(65535),
  /** Hanya untuk produk harga manual; diabaikan untuk produk lain. */
  unitPrice: z
    .string()
    .trim()
    .refine((v) => v === "" || (MONEY_RE.test(v) && Number(v) > 0), "Harga berupa angka > 0, tanpa titik ribuan.")
    .transform((v) => (v === "" ? null : v)),
  startDate: optionalDate,
};

/** Item di form input order: menunjuk akun lewat `accountKey` (id sementara di form). */
export const newOrderItemSchema = z.object({ accountKey: z.string().min(1, "Pilih akun."), ...itemFields });

/** Item yang ditambahkan ke order yang sudah ada. */
export const addOrderItemSchema = z.object({ orderAccountId: id, ...itemFields });
export type AddOrderItemInput = z.input<typeof addOrderItemSchema>;
export type OrderItemData = z.output<typeof addOrderItemSchema>;

// ------------------------------------------------------------------ order
export const createOrderSchema = z
  .object({
    gameId: id,
    customer: customerSchema,
    ...discordAccountFields,
    /** Simpan akun Discord order ini sebagai default pelanggan (tb_customer). */
    setDiscordAsDefault: z.boolean(),
    estimatedCompletion: optionalDateTimeLocal,
    notes: optionalText("Catatan", 2000),
    accounts: z
      .array(accountSchema.extend({ key: z.string().min(1) }))
      .min(1, "Minimal 1 akun game.")
      .max(20, "Maksimal 20 akun per order."),
    items: z.array(newOrderItemSchema).min(1, "Minimal 1 item.").max(200),
  })
  .superRefine((v, ctx) => {
    const keys = new Set(v.accounts.map((a) => a.key));
    v.items.forEach((item, index) => {
      if (!keys.has(item.accountKey)) {
        ctx.addIssue({ code: "custom", path: ["items", index, "accountKey"], message: "Pilih akun." });
      }
    });
  });
export type CreateOrderInput = z.input<typeof createOrderSchema>;
export type CreateOrderData = z.output<typeof createOrderSchema>;

// ------------------------------------------------------------------ self order (publik)
/** Data yang diisi pelanggan sendiri. Username Discord wajib karena itu satu-satunya jalur kontak. */
export const selfOrderContactSchema = z.object({
  gameUid: gameUidSchema,
  customerName: requiredText("Nama", 100),
  gameServer: optionalText("Server", 20),
  discordUsername: z
    .string()
    .transform((v) => v.trim().replace(/^@+/, "").toLowerCase())
    .pipe(
      z
        .string()
        .min(1, { error: "Username Discord wajib diisi.", abort: true })
        .regex(/^[a-z0-9._]{2,32}$/, "Username Discord 2–32 karakter: huruf, angka, titik, atau garis bawah."),
    ),
  discordUserId: discordAccountFields.discordUserId,
});

export const selfOrderSchema = selfOrderContactSchema.extend({
  gameId: id,
  /** Total yang dilihat pelanggan (sen); order ditolak bila harga sudah berubah. */
  expectedTotalCents: z.number().int().positive(),
  items: z
    .array(z.object({ productId: id, qty: z.number().int().min(1).max(MAX_SIM_QTY) }))
    .min(1, "Pilih minimal 1 produk.")
    .max(50, "Maksimal 50 produk per pesanan."),
});
export type SelfOrderInput = z.input<typeof selfOrderSchema>;

export const orderInfoSchema = z.object({
  ...discordAccountFields,
  estimatedCompletion: optionalDateTimeLocal,
  notes: optionalText("Catatan", 2000),
});
export type OrderInfoInput = z.input<typeof orderInfoSchema>;

export const orderStatusSchema = z.enum(ORDER_STATUSES);
export const detailStatusSchema = z.enum(DETAIL_STATUSES);

// ------------------------------------------------------------------ pembayaran
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_PROOF_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Teks rupiah bulat ("Rp45.000" / "45000") menjadi deretan angka. */
const rupiahDigits = z.string().transform((v) => v.replace(/^\s*rp/i, "").replace(/[\s.]/g, ""));

/** Tip dari pelanggan: 0 atau kelipatan Rp1.000 sampai Rp1.000.000. */
export const customerTipSchema = rupiahDigits
  .pipe(z.string().regex(/^\d{1,9}$/, TIP_RULE))
  .transform(Number)
  .refine(isValidCustomerTip, TIP_RULE);

/** Tip dari admin (konfirmasi / catat manual): nominal yang benar-benar masuk, kosong = 0. */
export const adminTipSchema = rupiahDigits
  .pipe(z.string().regex(/^\d{0,9}$/, "Tip berupa angka rupiah bulat, 0 atau lebih."))
  .transform(Number);

/** Bukti dari pelanggan. Nominal harus = total order + tip (dicek di service). Nominal boleh diketik "Rp45.000" / "45000" (rupiah bulat). */
export const paymentProofSchema = z.object({
  orderCode: orderCodeSchema,
  gameUid: gameUidSchema,
  amount: rupiahDigits.pipe(z.string().regex(/^[1-9]\d{0,9}$/, "Isi nominal yang dibayar, mis. 45000.")),
  tip: customerTipSchema.default(0),
});
export type PaymentProofInput = z.input<typeof paymentProofSchema>;

export const rejectReasonSchema = requiredText("Alasan", 255);

export const paymentMethodSchema = z.enum(PAYMENT_METHODS, { error: "Pilih metode pembayaran." });
