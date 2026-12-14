/**
 * Tes integrasi order & pembayaran terhadap db_toko_joki_test.
 * Hanya memakai produk tanpa patch (tidak terpengaruh tes rolling patch).
 */
import { existsSync } from "node:fs";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatDateData } from "@/lib/format";
import type { CreateOrderInput } from "@/lib/validation/order";
import { db } from "@/server/db";
import { tbOrder, tbPayment } from "@/server/db/schema";
import { resolveProofPath } from "@/server/proof-storage";
import { createCategory } from "./category";
import {
  addOrderItem,
  changeOrderStatus,
  createOrder,
  deleteOrderAccount,
  getOrderDetail,
  removeOrderItem,
} from "./order";
import { upsertPackageItem } from "./package";
import { getProofFile, recordPayment } from "./payment";
import { createProduct } from "./product";

let packageId: number;

beforeAll(async () => {
  // Paket uji: Daily 7 hari + Planet A Area 1 (keduanya tanpa patch).
  const categoryId = await createCategory(1, { categoryName: "Paket Tes Order", parentId: "" });
  packageId = await createProduct({
    categoryId: String(categoryId),
    patchId: "",
    productName: "Paket Mingguan",
    serviceType: "package",
    isManualPrice: false,
    price: "25000",
    minQty: "1",
    estimatedHours: "",
    description: "",
    isActive: true,
  });
  await upsertPackageItem(packageId, { itemProductId: "12", qty: "7" });
  await upsertPackageItem(packageId, { itemProductId: "1", qty: "1" });
});

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

const baseOrder = (overrides: Partial<CreateOrderInput> = {}): CreateOrderInput => ({
  gameId: "1",
  customer: { whatsappNumber: "0899 1111 2222", customerName: "Pelanggan Tes", discordId: "", discordUsername: "" },
  estimatedCompletion: "2026-12-31T22:00",
  notes: "",
  accounts: [
    { key: "a", accountLabel: "Akun 1", gameUid: "800000001", gameServer: "Asia" },
    { key: "b", accountLabel: "Akun 2", gameUid: "", gameServer: "" },
  ],
  items: [
    { accountKey: "a", productId: "1", qty: "2", unitPrice: "", startDate: "" }, // 2 x 10.000
    { accountKey: "a", productId: "14", qty: "1", unitPrice: "80000", startDate: "" }, // build manual
    { accountKey: "b", productId: "12", qty: "7", unitPrice: "", startDate: "2026-12-20" }, // 7 x 3.000
  ],
  ...overrides,
});

describe("createOrder", () => {
  it("membuat pelanggan, akun, detail, kode order, dan total", async () => {
    const { orderId, orderCode } = await createOrder(2, baseOrder());
    const today = formatDateData(new Date()).replaceAll("-", "");
    expect(orderCode).toMatch(new RegExp(`^KRD${today}\\d{3}[A-Z0-9]{5}$`));

    const order = (await getOrderDetail(orderId))!;
    expect(order).toMatchObject({
      orderStatus: "pending_payment",
      totalPrice: "121000.00",
      whatsappNumber: "089911112222",
      estimatedCompletion: "2026-12-31 22:00:00",
    });
    expect(order.accounts).toHaveLength(2);
    const daily = order.details.find((d) => d.productId === 12)!;
    expect(daily).toMatchObject({ startDate: "2026-12-20", endDate: "2026-12-26", subtotal: "21000.00" });

    // order kedua hari ini mendapat urutan berikutnya; pelanggan sama dipakai ulang (WA format lain)
    const second = await createOrder(
      2,
      baseOrder({ customer: { whatsappNumber: "+62 899-1111-2222", customerName: "Nama Lain", discordId: "", discordUsername: "" } }),
    );
    expect(Number(second.orderCode.slice(11, 14))).toBe(Number(orderCode.slice(11, 14)) + 1);
    const secondDetail = (await getOrderDetail(second.orderId))!;
    expect(secondDetail.customerId).toBe(order.customerId);
    expect(secondDetail.customerName).toBe("Pelanggan Tes");
  });

  it("memecah paket menjadi baris paket + anak berharga 0", async () => {
    const { orderId } = await createOrder(
      2,
      baseOrder({
        accounts: [{ key: "a", accountLabel: "Akun utama", gameUid: "", gameServer: "" }],
        items: [{ accountKey: "a", productId: String(packageId), qty: "1", unitPrice: "", startDate: "2026-12-21" }],
      }),
    );
    const order = (await getOrderDetail(orderId))!;
    const parent = order.details.find((d) => d.parentDetailId === null)!;
    const children = order.details.filter((d) => d.parentDetailId === parent.orderDetailId);
    expect(parent).toMatchObject({ productName: "Paket Mingguan", unitPrice: "25000.00", qty: 1 });
    expect(children.map((c) => [c.productId, c.unitPrice, c.qty])).toEqual(
      expect.arrayContaining([
        [12, "0.00", 7],
        [1, "0.00", 1],
      ]),
    );
    expect(children.find((c) => c.productId === 12)?.endDate).toBe("2026-12-27");
    expect(order.totalPrice).toBe("25000.00");
  });

  it("menolak aturan item yang dilanggar tanpa menyimpan apa pun", async () => {
    const before = await db.select({ id: tbOrder.orderId }).from(tbOrder);
    const one = (item: CreateOrderInput["items"][number]) => baseOrder({ items: [item] });
    await expect(createOrder(2, one({ accountKey: "a", productId: "12", qty: "6", unitPrice: "", startDate: "" }))).rejects.toThrow(
      "minimal 7",
    );
    await expect(createOrder(2, one({ accountKey: "a", productId: "14", qty: "1", unitPrice: "", startDate: "" }))).rejects.toThrow(
      "harga manual",
    );
    await expect(createOrder(2, one({ accountKey: "a", productId: "4", qty: "1", unitPrice: "", startDate: "" }))).rejects.toThrow(
      "tidak tersedia",
    );
    await expect(
      createOrder(2, one({ accountKey: "a", productId: String(packageId), qty: "2", unitPrice: "", startDate: "" })),
    ).rejects.toThrow("harus 1");
    const after = await db.select({ id: tbOrder.orderId }).from(tbOrder);
    expect(after).toHaveLength(before.length);
  });
});

describe("ubah order, status, dan pembayaran", () => {
  it("item bisa diubah saat menunggu bayar, terkunci setelah lunas", async () => {
    const { orderId } = await createOrder(2, baseOrder());
    let order = (await getOrderDetail(orderId))!;
    const accountB = order.accounts.find((a) => a.accountLabel === "Akun 2")!;

    await addOrderItem(orderId, {
      orderAccountId: String(accountB.orderAccountId),
      productId: "1",
      qty: "1",
      unitPrice: "",
      startDate: "",
    });
    order = (await getOrderDetail(orderId))!;
    expect(order.totalPrice).toBe("131000.00");

    const build = order.details.find((d) => d.productId === 14)!;
    await removeOrderItem(build.orderDetailId);
    order = (await getOrderDetail(orderId))!;
    expect(order.totalPrice).toBe("51000.00");

    // status manual: pending -> paid TIDAK boleh (harus lewat bukti bayar)
    await expect(changeOrderStatus(orderId, "paid")).rejects.toThrow("otomatis");
    await expect(changeOrderStatus(orderId, "in_progress")).rejects.toThrow("tidak diizinkan");

    // pembayaran: gambar PNG -> WebP; trigger menjadikan order "paid"
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#17734F" } }).png().toBuffer();
    const file = new File([new Uint8Array(png)], "bukti.png", { type: "image/png" });
    await expect(recordPayment(orderId, 2, "qris", new File(["x"], "a.txt", { type: "text/plain" }))).rejects.toThrow(
      "JPG, PNG, atau WebP",
    );
    await recordPayment(orderId, 2, "qris", file);

    order = (await getOrderDetail(orderId))!;
    expect(order.orderStatus).toBe("paid");
    expect(order.payment).toMatchObject({ paymentMethod: "qris", amount: "51000.00", uploadedByName: "Admin Utama" });
    expect(order.payment!.proofPath).toMatch(/^\d{4}\/\d{2}\/KRD\d{11}[A-Z0-9]{5}-[A-Z0-9]{6}\.webp$/);
    expect(existsSync(resolveProofPath(order.payment!.proofPath!))).toBe(true);
    const proof = await getProofFile(order.payment!.paymentId);
    expect(proof.status).toBe("ok");
    if (proof.status === "ok") expect((await sharp(proof.data).metadata()).format).toBe("webp");

    await expect(recordPayment(orderId, 2, "qris", file)).rejects.toThrow("tidak sedang menunggu pembayaran");
    await expect(
      addOrderItem(orderId, { orderAccountId: String(accountB.orderAccountId), productId: "1", qty: "1", unitPrice: "", startDate: "" }),
    ).rejects.toThrow("menunggu pembayaran");
    await expect(deleteOrderAccount(accountB.orderAccountId)).rejects.toThrow("menunggu pembayaran");

    // alur maju + final
    await changeOrderStatus(orderId, "in_progress");
    await changeOrderStatus(orderId, "completed");
    await expect(changeOrderStatus(orderId, "cancelled")).rejects.toThrow("tidak diizinkan");

    const payments = await db.select().from(tbPayment).where(eq(tbPayment.orderId, orderId));
    expect(payments).toHaveLength(1);
  });

  it("order belum bayar bisa dibatalkan (pembayaran gagal)", async () => {
    const { orderId } = await createOrder(2, baseOrder());
    await changeOrderStatus(orderId, "cancelled");
    expect((await getOrderDetail(orderId))!.orderStatus).toBe("cancelled");
  });
});
