/** Tes integrasi data laporan Excel terhadap db_toko_joki_test. */
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayJakarta } from "@/lib/format";
import type { CreateOrderInput } from "@/lib/validation/order";
import { db } from "@/server/db";
import { createCategory } from "./category";
import { createOrder, changeOrderStatus } from "./order";
import { upsertPackageItem } from "./package";
import { recordPayment } from "./payment";
import { createProduct } from "./product";
import { getReportData } from "./report";

const today = todayJakarta();
let paidCode: string;
let cancelledCode: string;

const order = (contact: string, items: CreateOrderInput["items"]): CreateOrderInput => ({
  gameId: "1",
  customer: { contact, customerName: "Pelanggan Laporan", tiktokUsername: "laporan.tt" },
  discordUserId: "",
  discordUsername: "",
  setDiscordAsDefault: true,
  estimatedCompletion: "",
  notes: "CATATAN RAHASIA",
  accounts: [{ key: "a", accountLabel: "Akun Laporan", gameUid: "", gameServer: "" }],
  items,
});

beforeAll(async () => {
  // Paket uji tanpa patch (tidak terpengaruh tes rolling patch): Daily 7 hari + Planet A Area 1.
  const categoryId = await createCategory(1, { categoryName: "Paket Tes Laporan", parentId: "" });
  const packageId = await createProduct({
    categoryId: String(categoryId),
    patchId: "",
    productName: "Paket Laporan",
    serviceType: "package",
    isManualPrice: false,
    price: "25000",
    minQty: "1",
    estimatedHours: "",
    description: "",
    imageUrl: "",
    isActive: true,
  });
  await upsertPackageItem(packageId, { itemProductId: "12", qty: "7" });
  await upsertPackageItem(packageId, { itemProductId: "1", qty: "1" });

  // Pesanan lunas: 2 x Planet A Area 1 (10.000) + paket 25.000 (dipecah jadi baris anak berharga 0).
  const paid = await createOrder(
    2,
    order("laporan@example.com", [
      { accountKey: "a", productId: "1", qty: "2", unitPrice: "", startDate: "" },
      { accountKey: "a", productId: String(packageId), qty: "1", unitPrice: "", startDate: today },
    ]),
  );
  paidCode = paid.orderCode;
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#2563C9" } }).png().toBuffer();
  await recordPayment(paid.orderId, 2, "bank_transfer", new File([new Uint8Array(png)], "bukti.png", { type: "image/png" }));

  // Pesanan dibatalkan.
  const cancelled = await createOrder(
    2,
    order("laporan@example.com", [{ accountKey: "a", productId: "1", qty: "1", unitPrice: "", startDate: "" }]),
  );
  cancelledCode = cancelled.orderCode;
  await changeOrderStatus(cancelled.orderId, "cancelled");
});

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

describe("getReportData", () => {
  it("bawaan tanpa dibatalkan; transaksi berisi kontak, TikTok, admin, pembayaran", async () => {
    const data = await getReportData({ from: today, to: today, statuses: ["pending_payment", "paid", "in_progress", "completed"] });
    const codes = data.transactions.map((t) => t.orderCode);
    expect(codes).toContain(paidCode);
    expect(codes).not.toContain(cancelledCode);

    const paid = data.transactions.find((t) => t.orderCode === paidCode)!;
    expect(paid).toMatchObject({
      contactType: "email",
      contactValue: "laporan@example.com",
      tiktokUsername: "laporan.tt",
      adminName: "Admin Utama",
      accountCount: 1,
      totalPrice: "45000.00",
      paymentMethod: "bank_transfer",
      orderStatus: "paid",
    });
    expect(paid.paymentDate?.slice(0, 10)).toBe(today);
    expect(JSON.stringify(data)).not.toContain("CATATAN RAHASIA");
  });

  it("detail penjualan hanya baris berbayar, dengan jalur kategori lengkap", async () => {
    const data = await getReportData({ from: today, to: today, statuses: ["paid"] });
    const lines = data.details.filter((d) => d.orderCode === paidCode);
    expect(lines.map((d) => d.productName)).toEqual(["Planet A - Area 1", "Paket Laporan"]);
    expect(lines[0]).toMatchObject({ category: "Exploring > Planet A", qty: 2, unitPrice: "10000.00", subtotal: "20000.00" });
    expect(lines.every((d) => Number(d.unitPrice) > 0)).toBe(true);
  });

  it("pendapatan per tanggal bayar, pesanan dibatalkan tidak dihitung", async () => {
    const data = await getReportData({ from: today, to: today, statuses: ["cancelled"] });
    // filter status tidak berlaku untuk pendapatan: pembayaran lunas tetap terhitung
    expect(data.dailyRevenue).toHaveLength(1);
    expect(data.dailyRevenue[0]!.revenueCents).toBeGreaterThanOrEqual(4500000);
    expect(data.monthlyRevenue.map((m) => m.key)).toEqual([today.slice(0, 7)]);
    expect(data.summary.revenueCents).toBe(data.dailyRevenue[0]!.revenueCents);
    // pesanan dibatalkan masuk transaksi hanya bila dipilih
    expect(data.transactions.map((t) => t.orderCode)).toContain(cancelledCode);
    expect(data.transactions.every((t) => t.orderStatus === "cancelled")).toBe(true);
  });

  it("ringkasan, terlaris, dan pelanggan konsisten dengan transaksi", async () => {
    const data = await getReportData({ from: today, to: today, statuses: ["paid"] });
    expect(data.summary.totalOrders).toBe(data.transactions.length);
    expect(data.summary.paidOrders).toBe(data.transactions.length);
    expect(data.summary.activeCustomers).toBe(new Set(data.transactions.map((t) => t.customerId)).size);

    const area1 = data.bestSellers.find((b) => b.productName === "Planet A - Area 1")!;
    expect(area1.totalQty).toBeGreaterThanOrEqual(2);

    const customer = data.customers.find((c) => c.contactValue === "laporan@example.com")!;
    expect(customer).toMatchObject({ orderCount: 1, spentCents: 4500000, tiktokUsername: "laporan.tt" });
  });

  it("filter tidak valid ditolak", async () => {
    await expect(getReportData({ from: today, to: today, statuses: [] })).rejects.toThrow();
    await expect(getReportData({ from: "2026-12-31", to: "2026-12-01", statuses: ["paid"] })).rejects.toThrow();
  });

describe("sheet progres", () => {
  it("memuat item harian/mingguan (termasuk isi paket), bukan item tanpa pelacakan", async () => {
    const data = await getReportData({ from: today, to: today, statuses: ["pending_payment", "paid", "in_progress", "completed"] });
    const rows = data.progress.filter((row) => row.orderCode === paidCode);
    expect(rows).toEqual([
      {
        orderCode: paidCode,
        accountLabel: "Akun Laporan",
        productName: "Daily",
        tracking: "daily",
        target: 7,
        done: 0,
        missed: 0,
        unlogged: 7,
      },
    ]);
    expect(data.progress.some((row) => row.orderCode === cancelledCode)).toBe(false);
  });
});
});
