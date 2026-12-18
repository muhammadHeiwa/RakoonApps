/**
 * Tes handler slash command terhadap db_toko_joki_test: aturan kepemilikan, isi paket menjorok,
 * /progres harian & mingguan, dan pricelist (autocomplete + batas embed).
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CatalogProduct } from "@/lib/catalog";
import { db } from "@/server/db";
import { tbOrderAccount, tbProgressLog } from "@/server/db/schema";
import { createProduct } from "@/server/services/product";
import { createOrder, getOrderDetail } from "@/server/services/order";
import { upsertPackageItem } from "@/server/services/package";
import { checkOrderCommand } from "./handlers/cek-pesanan";
import { buildPricelistReply, CATEGORY_NOT_FOUND, pricelistAutocomplete, pricelistCommand } from "./handlers/pricelist";
import { NOT_A_TICKET, progressCommand } from "./handlers/progres";
import { embedLength, LIMIT, ORDER_NOT_FOUND, type CommandContext } from "./handlers/shared";

const OWNER = "700000000000000001";
const STRANGER = "700000000000000002";
const ADMIN = "700000000000000003";
const TICKET_CHANNEL = "800000000000000001";
const TODAY = "2026-12-17";

let orderCode: string;

const ctx = (overrides: Partial<CommandContext> = {}): CommandContext => ({
  userId: OWNER,
  isAdmin: false,
  channelId: TICKET_CHANNEL,
  options: {},
  today: TODAY,
  domainUrl: "https://rakoon.example.id",
  ...overrides,
});

beforeAll(async () => {
  // Paket uji tanpa patch: isi Planet A Area 1 (kategori 14 = Paket Patch).
  const packageId = await createProduct({
    categoryId: "14",
    patchId: "",
    productName: "Paket Discord",
    serviceType: "package",
    isManualPrice: false,
    price: "20000",
    minQty: "1",
    estimatedHours: "",
    description: "",
    imageUrl: "",
    isActive: true,
  });
  await upsertPackageItem(packageId, { itemProductId: "1", qty: "1" });

  const order = await createOrder(2, {
    gameId: "1",
    customer: { contact: "0899 6666 1234", customerName: "Pelanggan Discord" },
    discordUserId: OWNER,
    discordUsername: "pelanggan",
    setDiscordAsDefault: true,
    estimatedCompletion: "",
    notes: "CATATAN INTERNAL",
    accounts: [
      { key: "a", accountLabel: "Akun Utama", gameUid: "800123456", gameServer: "Asia" },
      { key: "b", accountLabel: "Akun Kedua", gameUid: "", gameServer: "" },
    ],
    items: [
      { accountKey: "a", productId: "12", qty: "7", unitPrice: "", startDate: "2026-12-14" }, // Daily
      { accountKey: "a", productId: "16", qty: "2", unitPrice: "", startDate: "2026-12-10" }, // mingguan
      { accountKey: "b", productId: String(packageId), qty: "1", unitPrice: "", startDate: "" },
    ],
  });
  orderCode = order.orderCode;

  const detail = (await getOrderDetail(order.orderId))!;
  const daily = detail.details.find((d) => d.productId === 12)!;
  const weekly = detail.details.find((d) => d.productId === 16)!;
  await db
    .update(tbOrderAccount)
    .set({ discordTicketId: TICKET_CHANNEL })
    .where(eq(tbOrderAccount.orderAccountId, daily.orderAccountId));
  await db.insert(tbProgressLog).values([
    { orderDetailId: daily.orderDetailId, logDate: "2026-12-14", progressStatus: "done" },
    { orderDetailId: daily.orderDetailId, logDate: "2026-12-15", progressStatus: "missed" },
    { orderDetailId: weekly.orderDetailId, logDate: "2026-12-10", progressStatus: "done" },
  ]);
});

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

describe("/cek-pesanan", () => {
  it("pemilik (akun Discord pesanan) melihat pesanannya; kode tidak peka huruf besar/kecil", async () => {
    const reply = await checkOrderCommand(ctx({ options: { kode: ` ${orderCode.toLowerCase()} ` } }));
    const embed = reply.embeds![0]!;
    expect(embed.title).toBe(`Pesanan ${orderCode}`);
    const field = (name: string) => embed.fields!.find((f) => f.name === name)?.value;
    expect(field("Status")).toBe("Menunggu bayar");
    expect(field("Pembayaran")).toBe("Belum dibayar");
    expect(field("Total")).toBe("Rp71.000"); // 7 x 3.000 + 2 x 15.000 + 20.000
    expect(field("Estimasi selesai")).toBe("Belum ditentukan");
    expect(field("Akun: Akun Utama")).toBe("• Daily 7 hari — Antre\n• Divergent Universe Mingguan 2 minggu — Antre");
    // Isi paket menjorok di bawah paketnya.
    expect(field("Akun: Akun Kedua")).toBe("• Paket Discord ×1 — Antre\n\u2003└ Planet A - Area 1 ×1 — Antre");
  });

  it("tidak membocorkan catatan, kontak, atau UID", async () => {
    const reply = await checkOrderCommand(ctx({ options: { kode: orderCode } }));
    const text = JSON.stringify(reply);
    for (const secret of ["CATATAN INTERNAL", "089966661234", "800123456", TICKET_CHANNEL]) expect(text).not.toContain(secret);
  });

  it("akun lain mendapat pesan yang sama persis dengan kode yang salah", async () => {
    const stranger = await checkOrderCommand(ctx({ userId: STRANGER, options: { kode: orderCode } }));
    const wrongCode = await checkOrderCommand(ctx({ options: { kode: "KRD20990101001ZZZZZ" } }));
    const invalid = await checkOrderCommand(ctx({ options: { kode: "<@everyone>" } }));
    expect(stranger).toEqual({ content: ORDER_NOT_FOUND });
    expect(wrongCode).toEqual(stranger);
    expect(invalid).toEqual(stranger);
  });

  it("admin (role admin) bisa melihat pesanan siapa pun", async () => {
    const reply = await checkOrderCommand(ctx({ userId: ADMIN, isAdmin: true, options: { kode: orderCode } }));
    expect(reply.embeds?.[0]?.title).toBe(`Pesanan ${orderCode}`);
  });
});

describe("/progres", () => {
  it("di luar channel tiket ditolak", async () => {
    expect(await progressCommand(ctx({ channelId: "800000000000000999" }))).toEqual({ content: NOT_A_TICKET });
    expect(await progressCommand(ctx({ channelId: null }))).toEqual({ content: NOT_A_TICKET });
  });

  it("di tiket: progres harian & mingguan akun itu", async () => {
    const embed = (await progressCommand(ctx())).embeds![0]!;
    expect(embed.title).toBe("Progres Akun Utama");
    expect(embed.description).toBe(`Pesanan ${orderCode} · Menunggu bayar`);
    expect(embed.fields).toEqual([
      {
        name: "Daily (Harian)",
        value:
          "Periode: 14 December 2026 – 20 December 2026\nTarget: 7 hari · Status: Antre\nDikerjakan: 1 · Terlewat: 1 · Belum dicatat: 2 hari (s/d hari ini)",
      },
      {
        name: "Divergent Universe Mingguan (Mingguan)",
        value:
          "Periode: 10 December 2026 – 23 December 2026\nTarget: 2 minggu · Status: Antre\nDikerjakan: 1 · Terlewat: 0 · Belum dicatat: 1 minggu (s/d hari ini)",
      },
    ]);
  });

  it("orang lain di channel tiket tidak melihat progres; admin bisa", async () => {
    expect(await progressCommand(ctx({ userId: STRANGER }))).toEqual({ content: ORDER_NOT_FOUND });
    const admin = await progressCommand(ctx({ userId: ADMIN, isAdmin: true }));
    expect(admin.embeds?.[0]?.fields).toHaveLength(2);
  });
});

describe("/pricelist", () => {
  it("autocomplete: kategori induk aktif, disaring teks yang diketik", async () => {
    const choices = await pricelistAutocomplete("weekly");
    expect(choices.some((c) => c.value === "15" && c.name.endsWith("Weekly Commission"))).toBe(true);
    expect(choices.every((c) => c.name.toLowerCase().includes("weekly"))).toBe(true);
    expect((await pricelistAutocomplete("")).length).toBeLessThanOrEqual(25);
    expect((await pricelistAutocomplete("")).some((c) => c.value === "2")).toBe(false); // sub-kategori tidak ikut
  });

  it("menampilkan produk kategori, dikelompokkan per jalur kategori", async () => {
    const reply = await pricelistCommand(ctx({ options: { kategori: "1" } }));
    expect(reply.content).toContain("Pricelist");
    expect(reply.content).toContain("https://rakoon.example.id/");
    const titles = reply.embeds!.map((embed) => embed.title);
    expect(titles).toContain("Exploring > Planet A");
    const planetA = reply.embeds!.find((embed) => embed.title === "Exploring > Planet A")!;
    expect(planetA.description).toContain("• **Planet A - Area 1**: Rp10.000");

    const weekly = await pricelistCommand(ctx({ options: { kategori: "15" } }));
    expect(weekly.embeds![0]!.description).toContain("Divergent Universe Mingguan**: Rp15.000 / minggu");
  });

  it("kategori tidak valid ditolak", async () => {
    expect(await pricelistCommand(ctx({ options: { kategori: "abc" } }))).toEqual({ content: CATEGORY_NOT_FOUND });
    expect(await pricelistCommand(ctx({ options: { kategori: "2" } }))).toEqual({ content: CATEGORY_NOT_FOUND });
  });

  it("daftar panjang tetap dalam batas embed dan diberi link website", () => {
    const products: CatalogProduct[] = Array.from({ length: 400 }, (_, i) => ({
      productId: i,
      productName: `Produk dengan nama yang cukup panjang nomor ${i}`,
      category: `Kategori ${Math.floor(i / 50)}`,
      topCategory: "Kategori",
      serviceType: "one_time",
      progressTracking: "none",
      unit: "item",
      price: "10000.00",
      isManualPrice: false,
      minQty: 1,
      patch: null,
      description: null,
      imageUrl: null,
      packageItems: [],
    }));
    const category = { categoryId: 1, categoryName: "Kategori", gameId: 1, gameName: "Game" };
    const reply = buildPricelistReply(category, products, "https://rakoon.example.id");
    expect(reply.embeds!.length).toBeLessThanOrEqual(LIMIT.embeds);
    expect(reply.embeds!.reduce((sum, embed) => sum + embedLength(embed), 0)).toBeLessThanOrEqual(LIMIT.total);
    expect(reply.embeds!.every((embed) => (embed.description ?? "").length <= LIMIT.description)).toBe(true);
    expect(reply.content).toMatch(/\d+ produk lainnya tidak muat di Discord\. Lihat selengkapnya: https:\/\/rakoon\.example\.id\//);
  });
});
