/** Tes integrasi self order, bukti pelanggan, dan pembatalan otomatis terhadap db_toko_joki_test. */
import { existsSync } from "node:fs";
import { eq } from "drizzle-orm";
import mysql, { type Connection } from "mysql2/promise";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SelfOrderInput } from "@/lib/validation/order";
import { db } from "@/server/db";
import { tbOrder, tbPayment, tbPaymentSubmission } from "@/server/db/schema";
import { resolveProofPath } from "@/server/proof-storage";
import { cancelUnpaidOrders } from "../../../scripts/cancel-unpaid-orders";
import { findCustomerByUid } from "./customer";
import { changeOrderStatus, createOrder, createSelfOrder, getOrderDetail, listOrders } from "./order";
import { checkOrder } from "./order-check";
import { recordPayment } from "./payment";
import { approveSubmission, getSubmissionProof, rejectSubmission, submitPaymentProof } from "./payment-submission";

let conn: Connection;
let png: Uint8Array<ArrayBuffer>;
let nextUid = 897000001;

beforeAll(async () => {
  conn = await mysql.createConnection({ uri: process.env.DATABASE_URL });
  png = new Uint8Array(
    await sharp({ create: { width: 20, height: 20, channels: 3, background: "#2563C9" } }).png().toBuffer(),
  );
});
afterAll(async () => {
  await conn.end();
  await (db as unknown as { $client: { end: () => Promise<void> } }).$client.end();
});

const proof = () => new File([png], "bukti.png", { type: "image/png" });
const input = (overrides: Partial<SelfOrderInput> = {}): SelfOrderInput => ({
  gameId: "1",
  gameUid: String(nextUid++),
  customerName: "Pelanggan Mandiri",
  gameServer: "Asia",
  discordUsername: " @Mandiri.HSR ",
  discordUserId: "",
  expectedTotalCents: 4_100_000, // 2 x 10.000 + 7 x 3.000
  items: [
    { productId: "1", qty: 2 },
    { productId: "12", qty: 7 },
  ],
  ...overrides,
});
const newOrder = async () => {
  const data = input();
  return { ...(await createSelfOrder(data)), gameUid: data.gameUid };
};
const pendingId = async (orderId: number) =>
  (await getOrderDetail(orderId))!.submissions.find((s) => s.status === "pending")!.submissionId;

describe("createSelfOrder", () => {
  it("order tanpa admin, satu akun dengan UID utama, harga dari database", async () => {
    const order = await newOrder();
    expect(order.totalPrice).toBe("41000.00");
    const detail = (await getOrderDetail(order.orderId))!;
    expect(detail).toMatchObject({
      adminName: null,
      orderStatus: "pending_payment",
      customerUid: order.gameUid,
      discordUsername: "mandiri.hsr",
      discordUserId: null,
    });
    expect(detail.accounts).toMatchObject([{ gameUid: order.gameUid, gameServer: "Asia" }]);
    expect((await listOrders({ q: order.orderCode })).rows[0]).toMatchObject({ adminId: null, hasPendingProof: false });
  });

  it("menolak harga berubah, harga manual, qty di bawah minimal, dan Discord kosong", async () => {
    await expect(createSelfOrder(input({ expectedTotalCents: 100 }))).rejects.toThrow("Harga baru saja berubah");
    await expect(createSelfOrder(input({ items: [{ productId: "14", qty: 1 }] }))).rejects.toThrow("lewat admin");
    await expect(createSelfOrder(input({ items: [{ productId: "12", qty: 6 }] }))).rejects.toThrow("minimal 7");
    await expect(createSelfOrder(input({ discordUsername: " " }))).rejects.toThrow("Username Discord wajib");
  });

  it("UID pelanggan lama: data pelanggan tidak diubah", async () => {
    const before = await findCustomerByUid("800123456");
    await createSelfOrder(input({ gameUid: "800123456", customerName: "Orang Lain", discordUserId: "400000000000000099" }));
    expect(await findCustomerByUid("800123456")).toEqual(before);
  });

  it("maksimal 3 self order belum dibayar per UID, walau dikirim bersamaan", async () => {
    const gameUid = String(nextUid++);
    await createSelfOrder(input({ gameUid }));
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => createSelfOrder(input({ gameUid }))));
    expect(results.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(2);
    await expect(
      (async () => {
        for (let i = 0; i < 3; i++) await createSelfOrder(input({ gameUid }));
      })(),
    ).rejects.toThrow("belum dibayar");
  });
});

describe("bukti pembayaran pelanggan", () => {
  it("kirim -> menunggu (belum lunas) -> konfirmasi -> lunas lewat trigger", async () => {
    const order = await newOrder();
    await submitPaymentProof({ ...order, amount: "Rp41.000" }, proof());

    expect((await checkOrder(order))!).toMatchObject({ orderStatus: "pending_payment", payment: { status: "review" }, autoCancel: true });
    expect((await listOrders({ needsReview: true })).rows.map((r) => r.orderId)).toContain(order.orderId);
    await expect(submitPaymentProof({ ...order, amount: "41000" }, proof())).rejects.toThrow("masih diperiksa");
    await expect(recordPayment(order.orderId, 2, "qris", proof())).rejects.toThrow("Konfirmasi atau tolak");

    const submissionId = await pendingId(order.orderId);
    expect(await getSubmissionProof(submissionId)).not.toBeNull();
    await approveSubmission(submissionId, 2);

    const detail = (await getOrderDetail(order.orderId))!;
    expect(detail.orderStatus).toBe("paid");
    expect(detail.payment).toMatchObject({ paymentMethod: "qris", amount: "41000.00", uploadedByName: "Admin Utama" });
    expect(existsSync(resolveProofPath(detail.payment!.proofPath!))).toBe(true);
    expect(await getSubmissionProof(submissionId)).toBeNull();
    expect((await checkOrder(order))!.payment).toBeNull();
    await expect(approveSubmission(submissionId, 2)).rejects.toThrow("sudah diperiksa");
  });

  it("konfirmasi bersamaan hanya membuat satu pembayaran", async () => {
    const order = await newOrder();
    await submitPaymentProof({ ...order, amount: "41000" }, proof());
    const id = await pendingId(order.orderId);
    const results = await Promise.allSettled([approveSubmission(id, 1), approveSubmission(id, 2)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await db.select().from(tbPayment).where(eq(tbPayment.orderId, order.orderId))).toHaveLength(1);
  });

  it("ditolak: alasan wajib dan tampil ke pelanggan, lalu bisa kirim ulang", async () => {
    const order = await newOrder();
    await submitPaymentProof({ ...order, amount: "36000" }, proof());
    const id = await pendingId(order.orderId);
    await expect(rejectSubmission(id, 2, "  ")).rejects.toThrow("Alasan wajib");
    await rejectSubmission(id, 2, "Nominal kurang Rp5.000");
    expect((await checkOrder(order))!).toMatchObject({
      orderStatus: "pending_payment",
      payment: { status: "rejected", reason: "Nominal kurang Rp5.000" },
    });
    await submitPaymentProof({ ...order, amount: "41000" }, proof());
    expect((await checkOrder(order))!.payment).toEqual({ status: "review" });
  });

  it("UID salah, nominal kosong, dan file bukan gambar ditolak tanpa menyimpan", async () => {
    const order = await newOrder();
    await expect(submitPaymentProof({ ...order, gameUid: "800654321", amount: "41000" }, proof())).rejects.toThrow("tidak ditemukan");
    await expect(submitPaymentProof({ ...order, amount: "0" }, proof())).rejects.toThrow("nominal");
    const fake = new File(["bukan gambar"], "x.png", { type: "image/png" });
    await expect(submitPaymentProof({ ...order, amount: "41000" }, fake)).rejects.toThrow("bukan gambar");
    expect((await getOrderDetail(order.orderId))!.submissions).toHaveLength(0);
  });

  it("order dibatalkan admin: bukti yang menunggu ikut ditutup", async () => {
    const order = await newOrder();
    await submitPaymentProof({ ...order, amount: "41000" }, proof());
    const id = await pendingId(order.orderId);
    await changeOrderStatus(order.orderId, "cancelled");
    expect((await getOrderDetail(order.orderId))!.submissions[0]!.status).toBe("rejected");
    await expect(approveSubmission(id, 2)).rejects.toThrow("sudah diperiksa");
    await expect(submitPaymentProof({ ...order, amount: "41000" }, proof())).rejects.toThrow("tidak sedang menunggu");
  });
});

describe("pembatalan otomatis 24 jam", () => {
  const age = (orderId: number, hours: number) =>
    conn.query("UPDATE tb_order SET tb_order.order_date = NOW() - INTERVAL ? HOUR WHERE tb_order.order_id = ?", [hours, orderId]);
  const statusOf = async (orderId: number) =>
    (await db.select({ s: tbOrder.orderStatus }).from(tbOrder).where(eq(tbOrder.orderId, orderId)))[0]!.s;

  it("hanya self order lama tanpa bukti yang menunggu atau baru diperiksa", async () => {
    await conn.query("SET time_zone = '+07:00'");
    const [old, fresh, waiting, rejectedNow, rejectedOld] = [
      await newOrder(),
      await newOrder(),
      await newOrder(),
      await newOrder(),
      await newOrder(),
    ];
    for (const order of [waiting, rejectedNow, rejectedOld]) await submitPaymentProof({ ...order, amount: "41000" }, proof());
    for (const order of [rejectedNow, rejectedOld]) await rejectSubmission(await pendingId(order.orderId), 2, "Buram");
    await db
      .update(tbPaymentSubmission)
      .set({ reviewedAt: "2026-01-01 00:00:00" })
      .where(eq(tbPaymentSubmission.orderId, rejectedOld.orderId));
    const byAdmin = await createOrder(2, {
      gameId: "1",
      customer: { gameUid: String(nextUid++), customerName: "Lewat Admin" },
      discordUserId: "",
      discordUsername: "",
      setDiscordAsDefault: false,
      estimatedCompletion: "",
      notes: "",
      accounts: [{ key: "a", accountLabel: "Akun 1", gameUid: "", gameServer: "" }],
      items: [{ accountKey: "a", productId: "1", qty: "1", unitPrice: "", startDate: "" }],
    });
    for (const order of [old, waiting, rejectedNow, rejectedOld, byAdmin]) await age(order.orderId, 25);
    await age(fresh.orderId, 23);

    expect(await cancelUnpaidOrders(conn)).toBe(2);
    expect(await statusOf(old.orderId)).toBe("cancelled");
    expect(await statusOf(rejectedOld.orderId)).toBe("cancelled");
    for (const order of [fresh, waiting, rejectedNow, byAdmin]) expect(await statusOf(order.orderId)).toBe("pending_payment");
  });
});
