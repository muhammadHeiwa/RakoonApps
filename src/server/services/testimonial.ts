import "server-only";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import type { TestimonialStage } from "@/lib/constants";
import { formatDateTimeData } from "@/lib/format";
import type { OrderStatus } from "@/lib/status";
import { testimonialStageFor } from "@/lib/testimonial";
import { testimonialSchema, type TestimonialInput } from "@/lib/validation/testimonial";
import { db } from "@/server/db";
import { tbCustomer, tbOrder, tbTestimonial } from "@/server/db/schema";
import { ER_DUP_ENTRY, mysqlErrno, ServiceError } from "./errors";

/** Error testimoni dengan status HTTP untuk Route Handler. */
export class TestimonialError extends ServiceError {
  constructor(
    readonly status: 404 | 409 | 422,
    message: string,
  ) {
    super(message);
  }
}

/** Stage yang perlu ditanyakan ke pelanggan sekarang, atau null (belum waktunya / sudah dikirim). */
export async function getOpenTestimonialStage(orderId: number, status: OrderStatus): Promise<TestimonialStage | null> {
  const stage = testimonialStageFor(status);
  if (!stage) return null;
  const [sent] = await db
    .select({ id: tbTestimonial.testimonialId })
    .from(tbTestimonial)
    .where(and(eq(tbTestimonial.orderId, orderId), eq(tbTestimonial.stage, stage)))
    .limit(1);
  return sent ? null : stage;
}

/** Simpan testimoni pelanggan. Teks disimpan apa adanya dan selalu di-escape React saat tampil. */
export async function submitTestimonial(input: TestimonialInput): Promise<void> {
  const data = testimonialSchema.parse(input);
  const [order] = await db
    .select({ orderId: tbOrder.orderId, orderStatus: tbOrder.orderStatus })
    .from(tbOrder)
    .innerJoin(tbCustomer, eq(tbCustomer.customerId, tbOrder.customerId))
    .where(and(eq(tbOrder.orderCode, data.orderCode), eq(tbCustomer.gameUid, data.gameUid)))
    .limit(1);
  if (!order) throw new TestimonialError(404, "Pesanan tidak ditemukan.");
  if (testimonialStageFor(order.orderStatus) !== data.stage) {
    throw new TestimonialError(422, "Status pesanan sudah berubah. Cek pesanan lagi untuk memberi testimoni.");
  }

  try {
    await db.insert(tbTestimonial).values({
      orderId: order.orderId,
      stage: data.stage,
      rating: data.rating,
      comment: data.comment,
      displayName: data.displayName,
      createdAt: formatDateTimeData(new Date()),
    });
  } catch (err) {
    // UNIQUE (order_id, stage) juga menahan dua kiriman yang datang bersamaan.
    if (mysqlErrno(err) === ER_DUP_ENTRY) throw new TestimonialError(409, "Testimoni sudah pernah dikirim");
    throw err;
  }
}

// ------------------------------------------------------------------ publik
export const PUBLIC_TESTIMONIAL_LIMIT = 6;

/** Testimoni yang ditampilkan admin, terbaru dulu. Kode order tidak dikirim ke publik. */
export async function listPublishedTestimonials() {
  return db
    .select({
      testimonialId: tbTestimonial.testimonialId,
      stage: tbTestimonial.stage,
      rating: tbTestimonial.rating,
      comment: tbTestimonial.comment,
      displayName: tbTestimonial.displayName,
      createdAt: tbTestimonial.createdAt,
    })
    .from(tbTestimonial)
    .where(eq(tbTestimonial.isPublished, 1))
    .orderBy(desc(tbTestimonial.createdAt), desc(tbTestimonial.testimonialId))
    .limit(PUBLIC_TESTIMONIAL_LIMIT);
}
export type PublicTestimonial = Awaited<ReturnType<typeof listPublishedTestimonials>>[number];

// ------------------------------------------------------------------ admin
export const TESTIMONIAL_PAGE_SIZE = 30;

export type TestimonialFilter = { stage?: TestimonialStage; rating?: number; published?: boolean; page?: number };

export async function listTestimonials(filter: TestimonialFilter) {
  const where = and(
    filter.stage ? eq(tbTestimonial.stage, filter.stage) : undefined,
    filter.rating ? eq(tbTestimonial.rating, filter.rating) : undefined,
    filter.published === undefined ? undefined : eq(tbTestimonial.isPublished, filter.published ? 1 : 0),
  );
  const page = Math.max(1, filter.page ?? 1);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        testimonialId: tbTestimonial.testimonialId,
        orderId: tbTestimonial.orderId,
        orderCode: tbOrder.orderCode,
        stage: tbTestimonial.stage,
        rating: tbTestimonial.rating,
        comment: tbTestimonial.comment,
        displayName: tbTestimonial.displayName,
        isPublished: tbTestimonial.isPublished,
        createdAt: tbTestimonial.createdAt,
      })
      .from(tbTestimonial)
      .innerJoin(tbOrder, eq(tbOrder.orderId, tbTestimonial.orderId))
      .where(where)
      .orderBy(desc(tbTestimonial.createdAt), desc(tbTestimonial.testimonialId))
      .limit(TESTIMONIAL_PAGE_SIZE)
      .offset((page - 1) * TESTIMONIAL_PAGE_SIZE),
    db.select({ value: count() }).from(tbTestimonial).where(where),
  ]);
  return { rows, total: total?.value ?? 0, pageSize: TESTIMONIAL_PAGE_SIZE };
}

async function assertExists(testimonialId: number) {
  const [row] = await db
    .select({ id: tbTestimonial.testimonialId })
    .from(tbTestimonial)
    .where(eq(tbTestimonial.testimonialId, testimonialId))
    .limit(1);
  if (!row) throw new ServiceError("Testimoni tidak ditemukan.");
}

export async function setTestimonialPublished(testimonialId: number, published: boolean): Promise<void> {
  await assertExists(testimonialId);
  await db
    .update(tbTestimonial)
    .set({ isPublished: published ? 1 : 0 })
    .where(eq(tbTestimonial.testimonialId, testimonialId));
}

export async function deleteTestimonial(testimonialId: number): Promise<void> {
  await assertExists(testimonialId);
  await db.delete(tbTestimonial).where(eq(tbTestimonial.testimonialId, testimonialId));
}

/** Rata-rata rating dan jumlah testimoni per stage sejak `since` (termasuk yang belum ditampilkan). */
export async function getTestimonialStats(since: string) {
  const rows = await db
    .select({
      stage: tbTestimonial.stage,
      average: sql<string>`AVG(${tbTestimonial.rating})`.mapWith(Number),
      total: count(),
    })
    .from(tbTestimonial)
    .where(gte(tbTestimonial.createdAt, since))
    .groupBy(tbTestimonial.stage);
  const forStage = (stage: TestimonialStage) => {
    const row = rows.find((item) => item.stage === stage);
    return { average: row?.average ?? null, total: row?.total ?? 0 };
  };
  return { paid: forStage("paid"), completed: forStage("completed") };
}
