/**
 * Tes integrasi log progres terhadap db_toko_joki_test.
 * Tanggal "hari ini" diinjeksi agar tes tidak bergantung pada tanggal sebenarnya.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CreateOrderInput } from "@/lib/validation/order";
import { db } from "@/server/db";
import { tbPayment, tbProgressLog } from "@/server/db/schema";
import { changeOrderStatus, createOrder, getOrderDetail, updateOrderItem } from "./order";
import { deleteProgressLog, getProgressItem, listProgressItems, saveProgressLog } from "./progress";

const TODAY = "2026-12-24";
let orderId: number;
let dailyId: number; // Daily 7 hari, 2026-12-20 s/d 2026-12-26
let oneTimeId: number;

const order: CreateOrderInput = {
  gameId: "1",
  customer: { contact: "0899 3333 4444", customerName: "Pelanggan Progres" },
  discordUserId: "",
  discordUsername: "",
  setDiscordAsDefault: true,
  estimatedCompletion: "",
  notes: "",
  accounts: [{ key: "a", accountLabel: "Akun 1", gameUid: "", gameServer: "" }],
  items: [
    { accountKey: "a", productId: "12", qty: "7", unitPrice: "", startDate: "2026-12-20" },
    { accountKey: "a", productId: "1", qty: "1", unitPrice: "", startDate: "" },
  ],
};

beforeAll(async () => {
  ({ orderId } = await createOrder(2, order));
  const detail = (await getOrderDetail(orderId))!;
  dailyId = detail.details.find((d) => d.productId === 12)!.orderDetailId;
  oneTimeId = detail.details.find((d) => d.productId === 1)!.orderDetailId;
});

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

const log = (date: string, status: "done" | "missed", notes = "") =>
  saveProgressLog(dailyId, { logDate: date, progressStatus: status, notes }, 2, TODAY);

describe("log progres", () => {
  it("ditolak sebelum order dikerjakan", async () => {
    await expect(log("2026-12-20", "done")).rejects.toThrow("Dikerjakan");
    // pembayaran (trigger -> paid), lalu admin memulai order
    await db.insert(tbPayment).values({ orderId, paymentMethod: "qris", amount: "31000", uploadedBy: 2 });
    await expect(log("2026-12-20", "done")).rejects.toThrow("Dikerjakan");
    await changeOrderStatus(orderId, "in_progress");
  });

  it("menolak tanggal di luar periode, tanggal mendatang, dan produk non-harian", async () => {
    await expect(log("2026-12-19", "done")).rejects.toThrow("di luar periode");
    await expect(log("2026-12-25", "done")).rejects.toThrow("akan datang");
    await expect(
      saveProgressLog(oneTimeId, { logDate: "2026-12-20", progressStatus: "done", notes: "" }, 2, TODAY),
    ).rejects.toThrow("harian atau mingguan");
    await expect(log("2026-02-30", "done")).rejects.toThrow("Tanggal tidak valid");
  });

  it("menyimpan, mengganti, dan menghapus log; status item ikut otomatis", async () => {
    expect((await getProgressItem(dailyId))!.detailStatus).toBe("queued");

    const first = await log("2026-12-20", "done");
    expect(first).toEqual({ orderId, detailStatus: "in_progress", tracking: "daily" });

    await log("2026-12-21", "missed", "Akun sedang dipakai pelanggan");
    await log("2026-12-21", "done", "  "); // ganti log tanggal yang sama (upsert)
    const rows = await db.select().from(tbProgressLog).where(eq(tbProgressLog.orderDetailId, dailyId));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.logDate === "2026-12-21")).toMatchObject({ progressStatus: "done", notes: null });

    await deleteProgressLog(dailyId, "2026-12-21", TODAY);
    await expect(deleteProgressLog(dailyId, "2026-12-21", TODAY)).rejects.toThrow("tidak ada");

    // tanggal mulai terkunci setelah ada log
    await expect(updateOrderItem(dailyId, { detailStatus: "in_progress", startDate: "2026-12-21" })).rejects.toThrow(
      "log progres",
    );
    await updateOrderItem(dailyId, { detailStatus: "in_progress", startDate: "2026-12-20" });
  });

  it("semua hari tercatat (termasuk missed) -> item selesai; hapus satu -> dikerjakan lagi", async () => {
    const later = "2026-12-30";
    for (const date of ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]) {
      await saveProgressLog(dailyId, { logDate: date, progressStatus: "done", notes: "" }, 2, later);
    }
    const last = await saveProgressLog(dailyId, { logDate: "2026-12-26", progressStatus: "missed", notes: "" }, 2, later);
    expect(last.detailStatus).toBe("completed");

    const item = (await getProgressItem(dailyId))!;
    expect(item.logs).toHaveLength(7);
    expect(item.endDate).toBe("2026-12-26"); // missed tidak menggeser tanggal selesai

    const list = await listProgressItems("active", "2026-12-26");
    const row = list.find((r) => r.orderDetailId === dailyId)!;
    expect(row).toMatchObject({ daysDone: 6, daysMissed: 1, todayStatus: "missed" });
    expect(list.some((r) => r.orderDetailId === oneTimeId)).toBe(false);

    const removed = await deleteProgressLog(dailyId, "2026-12-26", later);
    expect(removed.detailStatus).toBe("in_progress");
  });

  it("order selesai tidak bisa dicatat lagi", async () => {
    await changeOrderStatus(orderId, "completed");
    await expect(log("2026-12-24", "done")).rejects.toThrow("Dikerjakan");
    expect(await getProgressItem(oneTimeId)).toBeNull();
  });
});

describe("log progres mingguan", () => {
  // Divergent Universe Mingguan x3 mulai 2026-12-18: minggu 18–24 Dec, 25–31 Dec, 1–7 Jan.
  let weeklyOrderId: number;
  let weeklyId: number;
  const week = (date: string, status: "done" | "missed", today: string) =>
    saveProgressLog(weeklyId, { logDate: date, progressStatus: status, notes: "" }, 2, today);

  beforeAll(async () => {
    ({ orderId: weeklyOrderId } = await createOrder(2, {
      ...order,
      customer: { contact: "0899 3333 5555", customerName: "Pelanggan Mingguan" },
      items: [{ accountKey: "a", productId: "16", qty: "3", unitPrice: "", startDate: "2026-12-18" }],
    }));
    const detail = (await getOrderDetail(weeklyOrderId))!;
    weeklyId = detail.details[0]!.orderDetailId;
    expect(detail.details[0]!.endDate).toBe("2027-01-07");
    await db.insert(tbPayment).values({ orderId: weeklyOrderId, paymentMethod: "qris", amount: "45000", uploadedBy: 2 });
    await changeOrderStatus(weeklyOrderId, "in_progress");
  });

  it("hanya menerima tanggal awal minggu yang sudah berjalan", async () => {
    await expect(week("2026-12-19", "done", "2026-12-20")).rejects.toThrow("bukan awal minggu");
    await expect(week("2027-01-08", "done", "2027-01-20")).rejects.toThrow("bukan awal minggu");
    await expect(week("2026-12-25", "done", "2026-12-20")).rejects.toThrow("akan datang");
  });

  it("mencatat admin & waktu, status otomatis: selesai hanya bila semua minggu done", async () => {
    const first = await week("2026-12-18", "done", "2026-12-20");
    expect(first).toEqual({ orderId: weeklyOrderId, detailStatus: "in_progress", tracking: "weekly" });

    const [row] = await db.select().from(tbProgressLog).where(eq(tbProgressLog.orderDetailId, weeklyId));
    expect(row).toMatchObject({ confirmedBy: 2, logDate: "2026-12-18" });
    expect(row!.confirmedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    await week("2026-12-25", "done", "2027-01-02");
    const missed = await week("2027-01-01", "missed", "2027-01-02");
    expect(missed.detailStatus).toBe("in_progress"); // terlewat tidak menyelesaikan

    const done = await week("2027-01-01", "done", "2027-01-02");
    expect(done.detailStatus).toBe("completed");

    const item = (await getProgressItem(weeklyId))!;
    expect(item.progressTracking).toBe("weekly");
    expect(item.logs.every((l) => l.confirmedByName !== null)).toBe(true);

    const list = await listProgressItems("active", "2026-12-28");
    expect(list.find((r) => r.orderDetailId === weeklyId)).toMatchObject({ daysDone: 3, todayStatus: "done" });

    const removed = await deleteProgressLog(weeklyId, "2027-01-01", "2027-01-02");
    expect(removed.detailStatus).toBe("in_progress");
  });
});
