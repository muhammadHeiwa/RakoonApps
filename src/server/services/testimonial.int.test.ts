/** Tes integrasi testimoni (service + POST /api/testimonials) terhadap db_toko_joki_test. */
import mysql, { type Connection, type ResultSetHeader } from "mysql2/promise";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/testimonials/route";
import { ORDER_STATUSES } from "@/lib/constants";
import type { OrderStatus } from "@/lib/status";
import type { TestimonialInput } from "@/lib/validation/testimonial";
import { db } from "@/server/db";
import { checkOrder } from "./order-check";
import {
  deleteTestimonial,
  getTestimonialStats,
  listPublishedTestimonials,
  listTestimonials,
  setTestimonialPublished,
  submitTestimonial,
} from "./testimonial";

const ip = vi.hoisted(() => ({ value: "10.0.0.1" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": ip.value }) }));

const CODE = "KRD20261205001ANB9P"; // order contoh milik UID 800123456
const UID = "800123456";
let conn: Connection;
let orderId: number;
let originalStatus: OrderStatus;
let nextIp = 2;

const setStatus = (status: OrderStatus) =>
  conn.query("UPDATE tb_order SET tb_order.order_status = ? WHERE tb_order.order_id = ?", [status, orderId]);
const input = (overrides: Partial<TestimonialInput> = {}): TestimonialInput => ({
  orderCode: CODE,
  gameUid: UID,
  stage: "paid",
  rating: 5,
  comment: "Mantap",
  displayName: "Budi",
  ...overrides,
});
const post = (body: unknown) =>
  POST(new Request("http://localhost/api/testimonials", { method: "POST", body: JSON.stringify(body) }));

beforeAll(async () => {
  conn = await mysql.createConnection({ uri: process.env.DATABASE_URL });
  const [rows] = await conn.query("SELECT tb_order.order_id, tb_order.order_status FROM tb_order WHERE tb_order.order_code = ?", [CODE]);
  const [order] = rows as { order_id: number; order_status: OrderStatus }[];
  orderId = order!.order_id;
  originalStatus = order!.order_status;
});
beforeEach(async () => {
  await conn.query("DELETE FROM tb_testimonial");
  ip.value = `10.0.0.${nextIp++}`;
});
afterAll(async () => {
  await conn.query("DELETE FROM tb_testimonial");
  await setStatus(originalStatus);
  await conn.end();
  await (db as unknown as { $client: { end: () => Promise<void> } }).$client.end();
});

describe("eligibility per status", () => {
  const expected: Record<OrderStatus, "paid" | "completed" | null> = {
    pending_payment: null,
    paid: "paid",
    in_progress: "paid",
    completed: "completed",
    cancelled: null,
  };

  it.each(ORDER_STATUSES)("status %s", async (status) => {
    await setStatus(status);
    expect((await checkOrder({ orderCode: CODE, gameUid: UID }))?.testimonialStage).toBe(expected[status]);

    for (const stage of ["paid", "completed"] as const) {
      const response = await post(input({ stage }));
      expect(response.status).toBe(stage === expected[status] ? 201 : 422);
    }
    // Sudah dikirim -> modal tidak diminta lagi.
    expect((await checkOrder({ orderCode: CODE, gameUid: UID }))?.testimonialStage).toBeNull();
  });

  it("stage completed tetap diminta walau stage paid sudah diisi", async () => {
    await setStatus("in_progress");
    await submitTestimonial(input());
    await setStatus("completed");
    expect((await checkOrder({ orderCode: CODE, gameUid: UID }))?.testimonialStage).toBe("completed");
  });
});

describe("POST /api/testimonials", () => {
  beforeEach(() => setStatus("paid"));

  it("duplikat 409, juga saat dikirim bersamaan", async () => {
    const statuses = (await Promise.all([post(input()), post(input()), post(input())])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409, 409]);
    const again = await post(input());
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "Testimoni sudah pernah dikirim" });
  });

  it.each([0, 6, -1, 4.5, "5", null])("rating %s ditolak", async (rating) => {
    expect((await post({ ...input(), rating })).status).toBe(400);
    expect((await listTestimonials({})).total).toBe(0);
  });

  it("CHECK di database menolak rating di luar 1-5", async () => {
    for (const rating of [0, 6]) {
      await expect(
        conn.query("INSERT INTO tb_testimonial (order_id, stage, rating) VALUES (?, 'paid', ?)", [orderId, rating]),
      ).rejects.toThrow();
    }
  });

  it("menolak teks terlalu panjang, stage asing, dan isi bukan JSON", async () => {
    expect((await post(input({ comment: "a".repeat(501) }))).status).toBe(400);
    expect((await post(input({ displayName: "a".repeat(51) }))).status).toBe(400);
    expect((await post({ ...input(), stage: "cancelled" })).status).toBe(400);
    const broken = await POST(new Request("http://localhost/api/testimonials", { method: "POST", body: "{" }));
    expect(broken.status).toBe(400);
  });

  it("UID salah 404, dan maksimal 5 request per menit per IP", async () => {
    expect((await post(input({ gameUid: "899999999" }))).status).toBe(404);
    for (let i = 0; i < 4; i++) await post({});
    expect((await post(input())).status).toBe(429);
  });

  it("teks disimpan apa adanya, teks kosong menjadi NULL", async () => {
    const comment = "<script>alert(1)</script> & 'mantap' 👍\nbaris dua";
    await post(input({ comment, displayName: "  " }));
    expect((await listTestimonials({})).rows[0]).toMatchObject({ comment, displayName: null, isPublished: 0, orderCode: CODE });
  });
});

describe("admin & publik", () => {
  it("filter, tampilkan/sembunyikan, statistik, dan hapus", async () => {
    await setStatus("paid");
    await submitTestimonial(input({ rating: 4 }));
    await setStatus("completed");
    await submitTestimonial(input({ stage: "completed", rating: 5 }));

    expect((await listTestimonials({ stage: "paid" })).rows.map((row) => row.rating)).toEqual([4]);
    expect((await listTestimonials({ rating: 5 })).rows.map((row) => row.stage)).toEqual(["completed"]);
    expect(await listPublishedTestimonials()).toEqual([]);

    const id = (await listTestimonials({ stage: "completed" })).rows[0]!.testimonialId;
    await setTestimonialPublished(id, true);
    const [shown] = await listPublishedTestimonials();
    expect(shown).toMatchObject({ testimonialId: id, rating: 5 });
    expect(shown).not.toHaveProperty("orderCode");
    expect((await listTestimonials({ published: false })).total).toBe(1);

    expect(await getTestimonialStats("2000-01-01 00:00:00")).toEqual({
      paid: { average: 4, total: 1 },
      completed: { average: 5, total: 1 },
    });
    expect(await getTestimonialStats("2999-01-01 00:00:00")).toEqual({
      paid: { average: null, total: 0 },
      completed: { average: null, total: 0 },
    });

    await setTestimonialPublished(id, false);
    expect(await listPublishedTestimonials()).toEqual([]);
    await deleteTestimonial(id);
    await expect(deleteTestimonial(id)).rejects.toThrow("tidak ditemukan");
  });

  it("maksimal 6 testimoni publik, terbaru dulu", async () => {
    const [created] = await conn.query<ResultSetHeader>(
      `INSERT INTO tb_order (order_code, customer_id, game_id)
       SELECT CONCAT('TESTI-', seq.n), tb_order.customer_id, tb_order.game_id
       FROM tb_order, (SELECT 1 AS n UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7) AS seq
       WHERE tb_order.order_id = ?`,
      [orderId],
    );
    expect(created.affectedRows).toBe(7);
    await conn.query(
      `INSERT INTO tb_testimonial (order_id, stage, rating, is_published, created_at)
       SELECT tb_order.order_id, 'paid', 5, 1, CONCAT('2026-12-0', RIGHT(tb_order.order_code, 1), ' 10:00:00')
       FROM tb_order WHERE tb_order.order_code LIKE 'TESTI-%'`,
    );
    const days = (await listPublishedTestimonials()).map((row) => Number(row.createdAt.slice(8, 10)));
    expect(days).toEqual([7, 6, 5, 4, 3, 2]);

    await conn.query("DELETE FROM tb_order WHERE tb_order.order_code LIKE 'TESTI-%'");
    expect((await listTestimonials({})).total).toBe(0); // ON DELETE CASCADE
  });
});
