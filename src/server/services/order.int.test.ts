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
  updateOrderInfo,
} from "./order";
import { findCustomerByContact, listCustomers } from "./customer";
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
    imageUrl: "",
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
  customer: { contact: "0899 1111 2222", customerName: "Pelanggan Tes" },
  discordUserId: "",
  discordUsername: "",
  setDiscordAsDefault: true,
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
      contactType: "number",
      contactValue: "089911112222",
      estimatedCompletion: "2026-12-31 22:00:00",
    });
    expect(order.accounts).toHaveLength(2);
    const daily = order.details.find((d) => d.productId === 12)!;
    expect(daily).toMatchObject({ startDate: "2026-12-20", endDate: "2026-12-26", subtotal: "21000.00" });

    // order kedua hari ini mendapat urutan berikutnya; pelanggan sama dipakai ulang (nomor sama, pemisah berbeda)
    const second = await createOrder(
      2,
      baseOrder({ customer: { contact: "(0899) 1111-2222", customerName: "Nama Lain" } }),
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

describe("akun Discord per order", () => {
  const WA = "0899 2468 1357";
  const ID_A = "400000000000000001";
  const ID_B = "400000000000000002";
  const ID_C = "400000000000000003";
  const withDiscord = (discordUserId: string, discordUsername: string, setDiscordAsDefault: boolean, wa = WA) =>
    baseOrder({
      customer: { contact: wa, customerName: "Pelanggan Discord" },
      discordUserId,
      discordUsername,
      setDiscordAsDefault,
    });
  const defaultOf = async (wa = WA) => {
    const customer = (await findCustomerByContact(wa))!;
    return [customer.discordId, customer.discordUsername];
  };
  const discordOf = async (orderId: number) => {
    const order = (await getOrderDetail(orderId))!;
    return [order.discordUserId, order.discordUsername];
  };

  it("pelanggan baru: akun Discord order langsung jadi default pelanggan", async () => {
    const { orderId } = await createOrder(2, withDiscord(ID_A, "akun.a", false));
    expect(await discordOf(orderId)).toEqual([ID_A, "akun.a"]);
    expect(await defaultOf()).toEqual([ID_A, "akun.a"]);
  });

  it("akun lain tanpa dijadikan utama: order memakai akun baru, default pelanggan tetap", async () => {
    const { orderId } = await createOrder(2, withDiscord(ID_B, "akun.b", false));
    expect(await discordOf(orderId)).toEqual([ID_B, "akun.b"]);
    expect(await defaultOf()).toEqual([ID_A, "akun.a"]);
  });

  it("akun lain dijadikan utama: default pelanggan diganti, order lama tidak berubah", async () => {
    const first = await createOrder(2, withDiscord(ID_A, "akun.a", false));
    const { orderId } = await createOrder(2, withDiscord(ID_C, "akun.c", true));
    expect(await discordOf(orderId)).toEqual([ID_C, "akun.c"]);
    expect(await defaultOf()).toEqual([ID_C, "akun.c"]);
    expect(await discordOf(first.orderId)).toEqual([ID_A, "akun.a"]);
  });

  it("Discord dikosongkan tidak menghapus default pelanggan", async () => {
    const { orderId } = await createOrder(2, withDiscord("", "", true));
    expect(await discordOf(orderId)).toEqual([null, null]);
    expect(await defaultOf()).toEqual([ID_C, "akun.c"]);
  });

  it("satu akun Discord boleh dipakai pelanggan lain (tidak UNIQUE)", async () => {
    const wa = "0899 9753 1864";
    const { orderId } = await createOrder(2, withDiscord(ID_C, "akun.c", true, wa));
    expect(await discordOf(orderId)).toEqual([ID_C, "akun.c"]);
    expect(await defaultOf(wa)).toEqual([ID_C, "akun.c"]);
  });

  it("validasi Discord User ID 17-20 digit dan ubah akun Discord lewat info order", async () => {
    await expect(createOrder(2, withDiscord("12345", "", true))).rejects.toThrow("17–20 digit");
    const { orderId } = await createOrder(2, withDiscord("", "", false));
    await updateOrderInfo(orderId, { discordUserId: ID_B, discordUsername: "akun.b", estimatedCompletion: "", notes: "" });
    expect(await discordOf(orderId)).toEqual([ID_B, "akun.b"]);
    await expect(
      updateOrderInfo(orderId, { discordUserId: "abc", discordUsername: "", estimatedCompletion: "", notes: "" }),
    ).rejects.toThrow("17–20 digit");
  });
});

describe("username TikTok pelanggan", () => {
  const WA = "0899 1357 2468";
  const withTiktok = (tiktokUsername: string) =>
    baseOrder({ customer: { contact: WA, customerName: "Pelanggan TikTok", tiktokUsername } });
  const tiktokOf = async () => (await findCustomerByContact(WA))!.tiktokUsername;

  it("pelanggan baru: disimpan tanpa @ dan huruf kecil", async () => {
    const { orderId } = await createOrder(2, withTiktok(" @Pelanggan.TT "));
    expect(await tiktokOf()).toBe("pelanggan.tt");
    expect((await getOrderDetail(orderId))!.tiktokUsername).toBe("pelanggan.tt");
  });

  it("pelanggan lama: nilai baru memperbarui, kosong tidak menghapus", async () => {
    await createOrder(2, withTiktok("akun_baru"));
    expect(await tiktokOf()).toBe("akun_baru");
    await createOrder(2, withTiktok(""));
    expect(await tiktokOf()).toBe("akun_baru");
  });

  it("muncul dan bisa dicari di daftar pelanggan", async () => {
    const { rows } = await listCustomers({ q: "@AKUN_BARU" });
    expect(rows.map((row) => row.tiktokUsername)).toContain("akun_baru");
    const row = rows.find((r) => r.tiktokUsername === "akun_baru")!;
    expect(row).toMatchObject({ contactValue: "089913572468", orderCount: 3 });
    expect(Number(row.totalSpent)).toBeGreaterThan(0);
  });
});

describe("kontak pelanggan nomor atau email", () => {
  it("email: contact_type email, huruf kecil, dan dipakai ulang tanpa membedakan huruf besar", async () => {
    const order = (contact: string) => baseOrder({ customer: { contact, customerName: "Pelanggan Email" } });
    const first = await createOrder(2, order(" Pelanggan.Email@Example.COM "));
    const detail = (await getOrderDetail(first.orderId))!;
    expect(detail).toMatchObject({ contactType: "email", contactValue: "pelanggan.email@example.com" });

    const second = await createOrder(2, order("pelanggan.email@example.com"));
    expect((await getOrderDetail(second.orderId))!.customerId).toBe(detail.customerId);
    expect((await findCustomerByContact("PELANGGAN.EMAIL@example.com"))?.customerId).toBe(detail.customerId);
  });

  it("nomor: bukan hanya HP, awalan tidak diubah (62… dan 08… pelanggan berbeda)", async () => {
    const order = (contact: string) => baseOrder({ customer: { contact, customerName: "Pelanggan Nomor" } });
    const local = await createOrder(2, order("0899 8642 0000"));
    const intl = await createOrder(2, order("+62 899-8642-0000"));
    const short = await createOrder(2, order("12345"));
    const [a, b, c] = await Promise.all([local, intl, short].map((o) => getOrderDetail(o.orderId)));
    expect(a).toMatchObject({ contactType: "number", contactValue: "089986420000" });
    expect(b).toMatchObject({ contactType: "number", contactValue: "6289986420000" });
    expect(c).toMatchObject({ contactType: "number", contactValue: "12345" });
    expect(b!.customerId).not.toBe(a!.customerId);
  });

  it("kontak tidak valid ditolak saat membuat order", async () => {
    await expect(createOrder(2, baseOrder({ customer: { contact: "0812", customerName: "X" } }))).rejects.toThrow();
    await expect(createOrder(2, baseOrder({ customer: { contact: "x@", customerName: "X" } }))).rejects.toThrow();
  });
});
