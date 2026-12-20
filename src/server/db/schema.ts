/**
 * Skema Drizzle untuk db_toko_joki.
 *
 * Sumber kebenaran: database/db_toko_joki.sql. File ini dibuat dari `drizzle-kit pull`
 * lalu dirapikan karena introspeksi MariaDB (dev/XAMPP) kehilangan primary key, UNSIGNED,
 * dan default. Jangan pakai `drizzle-kit push/generate/migrate`; perubahan skema lewat
 * database/migrations/*.sql lalu sesuaikan file ini.
 *
 * - DECIMAL dikembalikan sebagai string (mis. "35000.00").
 * - DATE/DATETIME memakai mode string (zona waktu koneksi +07:00).
 * - TINYINT(1) bernilai 0/1.
 * - `subtotal` adalah kolom terhitung (STORED), jangan diisi.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  date,
  datetime,
  decimal,
  foreignKey,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  mysqlView,
  primaryKey,
  smallint,
  text,
  tinyint,
  unique,
  varchar,
} from "drizzle-orm/mysql-core";

import {
  ADMIN_ROLES,
  DETAIL_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PROGRESS_STATUSES,
  PROGRESS_TRACKINGS,
  SERVICE_TYPES,
  SUBMISSION_STATUSES,
  TESTIMONIAL_STAGES,
  UNITS,
} from "@/lib/constants";

export type { AdminRole, ServiceType, Unit } from "@/lib/constants";

// ---------------------------------------------------------------- 1. master data
export const tbGame = mysqlTable(
  "tb_game",
  {
    gameId: int("game_id", { unsigned: true }).autoincrement().primaryKey(),
    gameCode: varchar("game_code", { length: 10 }).notNull(),
    gameName: varchar("game_name", { length: 100 }).notNull(),
    isActive: tinyint("is_active").notNull().default(1),
    createdAt: datetime("created_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [unique("game_code").on(table.gameCode)],
);

export const tbPatch = mysqlTable(
  "tb_patch",
  {
    patchId: int("patch_id", { unsigned: true }).autoincrement().primaryKey(),
    gameId: int("game_id", { unsigned: true })
      .notNull()
      .references(() => tbGame.gameId, { onDelete: "restrict", onUpdate: "cascade" }),
    version: varchar("version", { length: 10 }).notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }),
    isActive: tinyint("is_active").notNull().default(1),
  },
  (table) => [unique("uq_patch_game_version").on(table.gameId, table.version)],
);

export const tbCategory = mysqlTable(
  "tb_category",
  {
    categoryId: int("category_id", { unsigned: true }).autoincrement().primaryKey(),
    gameId: int("game_id", { unsigned: true })
      .notNull()
      .references(() => tbGame.gameId, { onDelete: "restrict", onUpdate: "cascade" }),
    parentId: int("parent_id", { unsigned: true }),
    categoryName: varchar("category_name", { length: 100 }).notNull(),
    sortOrder: smallint("sort_order").notNull().default(0),
    isActive: tinyint("is_active").notNull().default(1),
    archivedAt: datetime("archived_at", { mode: "string" }),
  },
  (table) => [
    foreignKey({ columns: [table.parentId], foreignColumns: [table.categoryId], name: "fk_category_parent" })
      .onUpdate("cascade")
      .onDelete("restrict"),
  ],
);

export const tbProduct = mysqlTable(
  "tb_product",
  {
    productId: int("product_id", { unsigned: true }).autoincrement().primaryKey(),
    categoryId: int("category_id", { unsigned: true })
      .notNull()
      .references(() => tbCategory.categoryId, { onDelete: "restrict", onUpdate: "cascade" }),
    patchId: int("patch_id", { unsigned: true }).references(() => tbPatch.patchId, {
      onDelete: "restrict",
      onUpdate: "cascade",
    }),
    productName: varchar("product_name", { length: 150 }).notNull(),
    /** Urutan tampil di dalam kategori (pricelist); kecil lebih dulu, seri menurut nama. */
    sortOrder: smallint("sort_order", { unsigned: true }).notNull().default(0),
    serviceType: mysqlEnum("service_type", SERVICE_TYPES).notNull().default("one_time"),
    unit: mysqlEnum("unit", UNITS).notNull().default("item"),
    /** Pencatatan progres item: none, harian (per hari), atau mingguan (per minggu). */
    progressTracking: mysqlEnum("progress_tracking", PROGRESS_TRACKINGS).notNull().default("none"),
    price: decimal("price", { precision: 12, scale: 2 }),
    isManualPrice: tinyint("is_manual_price").notNull().default(0),
    minQty: smallint("min_qty", { unsigned: true }).notNull().default(1),
    estimatedHours: decimal("estimated_hours", { precision: 6, scale: 2 }),
    description: text("description"),
    /** URL gambar produk (https), tampil di pricelist. Tidak ikut disalin rolling patch. */
    imageUrl: varchar("image_url", { length: 500 }),
    isActive: tinyint("is_active").notNull().default(1),
    archivedAt: datetime("archived_at", { mode: "string" }),
    createdAt: datetime("created_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: datetime("updated_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("idx_product_active").on(table.isActive)],
);

export const tbPackageItem = mysqlTable(
  "tb_package_item",
  {
    packageId: int("package_id", { unsigned: true })
      .notNull()
      .references(() => tbProduct.productId, { onDelete: "cascade", onUpdate: "cascade" }),
    itemProductId: int("item_product_id", { unsigned: true })
      .notNull()
      .references(() => tbProduct.productId, { onDelete: "restrict", onUpdate: "cascade" }),
    qty: smallint("qty", { unsigned: true }).notNull().default(1),
    /** Posisi di dalam paket = urutan saat ditambahkan (kecil lebih dulu). */
    sortOrder: smallint("sort_order", { unsigned: true }).notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.packageId, table.itemProductId] })],
);

// ---------------------------------------------------------------- 2. users
export const tbAdmin = mysqlTable(
  "tb_admin",
  {
    adminId: int("admin_id", { unsigned: true }).autoincrement().primaryKey(),
    username: varchar("username", { length: 50 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    adminName: varchar("admin_name", { length: 100 }).notNull(),
    role: mysqlEnum("role", ADMIN_ROLES).notNull().default("admin"),
    isActive: tinyint("is_active").notNull().default(1),
    createdAt: datetime("created_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [unique("username").on(table.username)],
);

export const tbCustomer = mysqlTable(
  "tb_customer",
  {
    customerId: int("customer_id", { unsigned: true }).autoincrement().primaryKey(),
    customerName: varchar("customer_name", { length: 100 }).notNull(),
    /** UID game utama = identitas pelanggan (src/lib/game-uid.ts). NULL = pelanggan lama yang belum dilengkapi. */
    gameUid: varchar("game_uid", { length: 20 }),
    /** Default akun Discord (terakhir dipakai). Akun per order ada di tb_order. */
    discordId: varchar("discord_id", { length: 30 }),
    discordUsername: varchar("discord_username", { length: 50 }),
    /** Opsional; tanpa "@", huruf kecil (lihat src/lib/tiktok.ts). */
    tiktokUsername: varchar("tiktok_username", { length: 50 }),
    createdAt: datetime("created_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    unique("uq_customer_game_uid").on(table.gameUid),
    index("idx_customer_discord").on(table.discordId),
    index("idx_customer_tiktok").on(table.tiktokUsername),
  ],
);

// ---------------------------------------------------------------- 3. transactions
export const tbOrder = mysqlTable(
  "tb_order",
  {
    orderId: int("order_id", { unsigned: true }).autoincrement().primaryKey(),
    orderCode: varchar("order_code", { length: 20 }).notNull(),
    customerId: int("customer_id", { unsigned: true })
      .notNull()
      .references(() => tbCustomer.customerId, { onDelete: "restrict", onUpdate: "cascade" }),
    /** Akun Discord untuk order ini; dipakai semua tiket akun game-nya. */
    discordUserId: varchar("discord_user_id", { length: 30 }),
    discordUsername: varchar("discord_username", { length: 50 }),
    /** Admin yang menginput; NULL = self order dari pelanggan. */
    adminId: int("admin_id", { unsigned: true })
      .references(() => tbAdmin.adminId, { onDelete: "restrict", onUpdate: "cascade" }),
    gameId: int("game_id", { unsigned: true })
      .notNull()
      .references(() => tbGame.gameId, { onDelete: "restrict", onUpdate: "cascade" }),
    orderDate: datetime("order_date", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
    totalPrice: decimal("total_price", { precision: 12, scale: 2 }).notNull().default("0"),
    estimatedCompletion: datetime("estimated_completion", { mode: "string" }),
    orderStatus: mysqlEnum("order_status", ORDER_STATUSES).notNull().default("pending_payment"),
    notes: text("notes"),
  },
  (table) => [
    index("idx_order_status").on(table.orderStatus),
    index("idx_order_date").on(table.orderDate),
    unique("order_code").on(table.orderCode),
  ],
);

export const tbOrderAccount = mysqlTable("tb_order_account", {
  orderAccountId: int("order_account_id", { unsigned: true }).autoincrement().primaryKey(),
  orderId: int("order_id", { unsigned: true })
    .notNull()
    .references(() => tbOrder.orderId, { onDelete: "cascade", onUpdate: "cascade" }),
  accountLabel: varchar("account_label", { length: 50 }).notNull(),
  gameUid: varchar("game_uid", { length: 20 }),
  gameServer: varchar("game_server", { length: 20 }),
  discordTicketId: varchar("discord_ticket_id", { length: 30 }),
  ticketClosedAt: datetime("ticket_closed_at", { mode: "string" }),
});

export const tbOrderDetail = mysqlTable(
  "tb_order_detail",
  {
    orderDetailId: int("order_detail_id", { unsigned: true }).autoincrement().primaryKey(),
    orderId: int("order_id", { unsigned: true })
      .notNull()
      .references(() => tbOrder.orderId, { onDelete: "cascade", onUpdate: "cascade" }),
    orderAccountId: int("order_account_id", { unsigned: true })
      .notNull()
      .references(() => tbOrderAccount.orderAccountId, { onDelete: "cascade", onUpdate: "cascade" }),
    parentDetailId: int("parent_detail_id", { unsigned: true }),
    productId: int("product_id", { unsigned: true })
      .notNull()
      .references(() => tbProduct.productId, { onDelete: "restrict", onUpdate: "cascade" }),
    productName: varchar("product_name", { length: 150 }).notNull(),
    unitPrice: decimal("unit_price", { precision: 12, scale: 2 }).notNull(),
    qty: smallint("qty", { unsigned: true }).notNull().default(1),
    subtotal: decimal("subtotal", { precision: 12, scale: 2 }).generatedAlwaysAs(sql`unit_price * qty`, {
      mode: "stored",
    }),
    startDate: date("start_date", { mode: "string" }),
    endDate: date("end_date", { mode: "string" }),
    detailStatus: mysqlEnum("detail_status", DETAIL_STATUSES).notNull().default("queued"),
  },
  (table) => [
    foreignKey({ columns: [table.parentDetailId], foreignColumns: [table.orderDetailId], name: "fk_order_detail_parent" })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const tbPayment = mysqlTable(
  "tb_payment",
  {
    paymentId: int("payment_id", { unsigned: true }).autoincrement().primaryKey(),
    orderId: int("order_id", { unsigned: true })
      .notNull()
      .references(() => tbOrder.orderId, { onDelete: "cascade", onUpdate: "cascade" }),
    paymentMethod: mysqlEnum("payment_method", PAYMENT_METHODS).notNull(),
    /** Selalu total order (penjualan), tidak termasuk tip. */
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    /** Tip yang dikonfirmasi admin. */
    tipAmount: decimal("tip_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    proofPath: varchar("proof_path", { length: 255 }),
    proofDeletedAt: datetime("proof_deleted_at", { mode: "string" }),
    paymentDate: datetime("payment_date", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
    uploadedBy: int("uploaded_by", { unsigned: true }).references(() => tbAdmin.adminId, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
  },
  (table) => [unique("uq_payment_order").on(table.orderId)],
);

/** Bukti pembayaran dari pelanggan (QR DANA) yang diperiksa admin sebelum menjadi tb_payment. */
export const tbPaymentSubmission = mysqlTable(
  "tb_payment_submission",
  {
    submissionId: int("submission_id", { unsigned: true }).autoincrement().primaryKey(),
    orderId: int("order_id", { unsigned: true })
      .notNull()
      .references(() => tbOrder.orderId, { onDelete: "cascade", onUpdate: "cascade" }),
    /** Nominal yang diketik pelanggan (total order + tip). */
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    /** Tip yang dinyatakan pelanggan; yang dikonfirmasi admin ada di tb_payment. */
    tipAmount: decimal("tip_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    /** Pindah ke tb_payment saat dikonfirmasi. */
    proofPath: varchar("proof_path", { length: 255 }),
    proofDeletedAt: datetime("proof_deleted_at", { mode: "string" }),
    submissionStatus: mysqlEnum("submission_status", SUBMISSION_STATUSES).notNull().default("pending"),
    rejectReason: varchar("reject_reason", { length: 255 }),
    submittedAt: datetime("submitted_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
    reviewedBy: int("reviewed_by", { unsigned: true }).references(() => tbAdmin.adminId, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    reviewedAt: datetime("reviewed_at", { mode: "string" }),
  },
  (table) => [index("idx_submission_status").on(table.submissionStatus)],
);

/** Testimoni pelanggan dari Cek pesanan; tampil di pricelist setelah dipublikasikan admin. */
export const tbTestimonial = mysqlTable(
  "tb_testimonial",
  {
    testimonialId: int("testimonial_id", { unsigned: true }).autoincrement().primaryKey(),
    orderId: int("order_id", { unsigned: true })
      .notNull()
      .references(() => tbOrder.orderId, { onDelete: "cascade", onUpdate: "cascade" }),
    stage: mysqlEnum("stage", TESTIMONIAL_STAGES).notNull(),
    /** 1-5, dijaga CHECK chk_testimonial_rating. */
    rating: tinyint("rating").notNull(),
    comment: varchar("comment", { length: 500 }),
    /** NULL = tampil sebagai "Anonim". */
    displayName: varchar("display_name", { length: 50 }),
    isPublished: tinyint("is_published").notNull().default(0),
    createdAt: datetime("created_at", { mode: "string" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    unique("uq_testimonial_order_stage").on(table.orderId, table.stage),
    index("idx_testimonial_published").on(table.isPublished, table.createdAt),
  ],
);

export const tbProgressLog = mysqlTable(
  "tb_progress_log",
  {
    progressId: int("progress_id", { unsigned: true }).autoincrement().primaryKey(),
    orderDetailId: int("order_detail_id", { unsigned: true })
      .notNull()
      .references(() => tbOrderDetail.orderDetailId, { onDelete: "cascade", onUpdate: "cascade" }),
    logDate: date("log_date", { mode: "string" }).notNull(),
    progressStatus: mysqlEnum("progress_status", PROGRESS_STATUSES).notNull(),
    notes: varchar("notes", { length: 255 }),
    /** Admin yang mencatat log ini dan kapan (audit). */
    confirmedBy: int("confirmed_by", { unsigned: true }).references(() => tbAdmin.adminId, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    confirmedAt: datetime("confirmed_at", { mode: "string" }),
  },
  (table) => [unique("uq_progress_log").on(table.orderDetailId, table.logDate)],
);

// ---------------------------------------------------------------- 4. views (sudah ada di DB)
export const viewActivePricelist = mysqlView("view_active_pricelist", {
  gameName: varchar("game_name", { length: 100 }).notNull(),
  category: varchar("category", { length: 500 }),
  productId: int("product_id", { unsigned: true }).notNull(),
  productName: varchar("product_name", { length: 150 }).notNull(),
  serviceType: mysqlEnum("service_type", SERVICE_TYPES).notNull(),
  unit: mysqlEnum("unit", UNITS).notNull(),
  price: decimal("price", { precision: 12, scale: 2 }),
  isManualPrice: tinyint("is_manual_price").notNull(),
  minQty: smallint("min_qty", { unsigned: true }).notNull(),
  patch: varchar("patch", { length: 10 }),
  description: text("description"),
  imageUrl: varchar("image_url", { length: 500 }),
}).existing();

export const viewOrderCheck = mysqlView("view_order_check", {
  orderCode: varchar("order_code", { length: 20 }).notNull(),
  gameUid: varchar("game_uid", { length: 20 }),
  orderDate: datetime("order_date", { mode: "string" }).notNull(),
  orderStatus: mysqlEnum("order_status", ORDER_STATUSES).notNull(),
  estimatedCompletion: datetime("estimated_completion", { mode: "string" }),
  accountLabel: varchar("account_label", { length: 50 }).notNull(),
  productName: varchar("product_name", { length: 150 }).notNull(),
  qty: smallint("qty", { unsigned: true }).notNull(),
  subtotal: decimal("subtotal", { precision: 12, scale: 2 }),
  detailStatus: mysqlEnum("detail_status", DETAIL_STATUSES).notNull(),
}).existing();

export const viewOngoingOrders = mysqlView("view_ongoing_orders", {
  orderCode: varchar("order_code", { length: 20 }).notNull(),
  customerName: varchar("customer_name", { length: 100 }).notNull(),
  accountLabel: varchar("account_label", { length: 50 }).notNull(),
  gameUid: varchar("game_uid", { length: 20 }),
  productName: varchar("product_name", { length: 150 }).notNull(),
  qty: smallint("qty", { unsigned: true }).notNull(),
  detailStatus: mysqlEnum("detail_status", DETAIL_STATUSES).notNull(),
  estimatedCompletion: datetime("estimated_completion", { mode: "string" }),
}).existing();

export const viewMonthlyRevenue = mysqlView("view_monthly_revenue", {
  month: varchar("month", { length: 7 }),
  totalOrders: bigint("total_orders", { mode: "number" }).notNull(),
  totalRevenue: decimal("total_revenue", { precision: 34, scale: 2 }),
  totalTip: decimal("total_tip", { precision: 34, scale: 2 }),
}).existing();

export const viewBestSellingProducts = mysqlView("view_best_selling_products", {
  productId: int("product_id", { unsigned: true }).notNull(),
  productName: varchar("product_name", { length: 150 }).notNull(),
  timesOrdered: bigint("times_ordered", { mode: "number" }).notNull(),
  totalQty: decimal("total_qty", { precision: 27, scale: 0 }),
  totalRevenue: decimal("total_revenue", { precision: 34, scale: 2 }),
}).existing();

export const viewCustomerSummary = mysqlView("view_customer_summary", {
  customerId: int("customer_id", { unsigned: true }).notNull(),
  customerName: varchar("customer_name", { length: 100 }).notNull(),
  totalOrders: bigint("total_orders", { mode: "number" }).notNull(),
  totalSpent: decimal("total_spent", { precision: 34, scale: 2 }).notNull(),
  lastOrderDate: datetime("last_order_date", { mode: "string" }),
}).existing();

export const viewDurationProgress = mysqlView("view_duration_progress", {
  orderCode: varchar("order_code", { length: 20 }).notNull(),
  accountLabel: varchar("account_label", { length: 50 }).notNull(),
  orderDetailId: int("order_detail_id", { unsigned: true }).notNull(),
  productName: varchar("product_name", { length: 150 }).notNull(),
  tracking: mysqlEnum("tracking", PROGRESS_TRACKINGS).notNull(),
  /** Target = qty (jumlah hari untuk harian, jumlah minggu untuk mingguan). */
  target: smallint("target", { unsigned: true }).notNull(),
  startDate: date("start_date", { mode: "string" }),
  doneCount: decimal("done_count", { precision: 23, scale: 0 }),
  missedCount: decimal("missed_count", { precision: 23, scale: 0 }),
}).existing();

export type Game = typeof tbGame.$inferSelect;
export type Patch = typeof tbPatch.$inferSelect;
export type Category = typeof tbCategory.$inferSelect;
export type Product = typeof tbProduct.$inferSelect;
export type PackageItem = typeof tbPackageItem.$inferSelect;
export type Admin = typeof tbAdmin.$inferSelect;
