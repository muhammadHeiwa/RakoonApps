/** Nilai ENUM dari database (aman dipakai di client dan server). */
export const SERVICE_TYPES = ["one_time", "duration", "package"] as const;
export const UNITS = ["item", "day"] as const;
export const ADMIN_ROLES = ["owner", "admin"] as const;
export const ORDER_STATUSES = ["pending_payment", "paid", "in_progress", "completed", "cancelled"] as const;
export const DETAIL_STATUSES = ["queued", "in_progress", "completed", "cancelled"] as const;
export const PAYMENT_METHODS = ["qris", "bank_transfer"] as const;
export const SUBMISSION_STATUSES = ["pending", "approved", "rejected"] as const;
export const TESTIMONIAL_STAGES = ["paid", "completed"] as const;
export type TestimonialStage = (typeof TESTIMONIAL_STAGES)[number];
export const PROGRESS_STATUSES = ["done", "missed"] as const;
export const PROGRESS_TRACKINGS = ["none", "daily", "weekly"] as const;
export type ProgressTracking = (typeof PROGRESS_TRACKINGS)[number];

export type ServiceType = (typeof SERVICE_TYPES)[number];
export type Unit = (typeof UNITS)[number];
export type AdminRole = (typeof ADMIN_ROLES)[number];
