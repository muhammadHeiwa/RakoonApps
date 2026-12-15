/**
 * Tes integrasi tiket Discord terhadap db_toko_joki_test.
 * Discord di-mock: tidak ada request ke Discord sungguhan.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateOrderInput } from "@/lib/validation/order";
import { db } from "@/server/db";
import { tbOrderAccount } from "@/server/db/schema";
import { createOrder, getOrderDetail, updateOrderInfo } from "./order";
import { ServiceError } from "./errors";

const discord = vi.hoisted(() => ({
  createTicketChannel: vi.fn(),
  sendTicketMessage: vi.fn(),
  deleteTicketChannel: vi.fn(),
}));
vi.mock("@/server/discord/tickets", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/discord/tickets")>()),
  ...discord,
}));

const { broadcastToTickets, closeTicket, openTicket, sendToItemTicket } = await import("./ticket");

const CUSTOMER_DISCORD = "300000000000000001";
let orderId: number;
let accountA: number;
let accountB: number;
let detailA: number;

const order = (discordUserId: string, wa: string, setDiscordAsDefault = true): CreateOrderInput => ({
  gameId: "1",
  customer: { whatsappNumber: wa, customerName: "Pelanggan Tiket" },
  discordUserId,
  discordUsername: "tiket.test",
  setDiscordAsDefault,
  estimatedCompletion: "",
  notes: "",
  accounts: [
    { key: "a", accountLabel: "Akun Utama", gameUid: "", gameServer: "" },
    { key: "b", accountLabel: "Akun 2", gameUid: "", gameServer: "" },
  ],
  items: [
    { accountKey: "a", productId: "1", qty: "1", unitPrice: "", startDate: "" },
    { accountKey: "b", productId: "1", qty: "1", unitPrice: "", startDate: "" },
  ],
});

beforeAll(async () => {
  ({ orderId } = await createOrder(2, order(CUSTOMER_DISCORD, "0899 5555 6666")));
  const detail = (await getOrderDetail(orderId))!;
  accountA = detail.accounts.find((a) => a.accountLabel === "Akun Utama")!.orderAccountId;
  accountB = detail.accounts.find((a) => a.accountLabel === "Akun 2")!.orderAccountId;
  detailA = detail.details.find((d) => d.orderAccountId === accountA)!.orderDetailId;
});

beforeEach(() => {
  vi.clearAllMocks();
  discord.createTicketChannel.mockImplementation(async () => `9${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(0, 19));
  discord.sendTicketMessage.mockResolvedValue("msg");
  discord.deleteTicketChannel.mockResolvedValue("deleted");
});

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

const accountRow = async (id: number) =>
  (await db.select().from(tbOrderAccount).where(eq(tbOrderAccount.orderAccountId, id)))[0]!;

describe("tiket Discord", () => {
  it("membuat channel privat, menyimpan channel id, lalu langsung kirim sambutan yang men-tag pelanggan", async () => {
    process.env.DOMAIN_URL = "https://rakoon.example.id";
    const result = await openTicket(accountA, { message: "Silakan kirim data login di sini." });
    expect(result).toEqual({ orderId });
    expect(discord.createTicketChannel).toHaveBeenCalledWith({
      name: expect.stringMatching(/^krd\d{11}[a-z0-9]{5}-akun-utama$/),
      topic: expect.stringContaining("Akun Utama"),
      customerDiscordId: CUSTOMER_DISCORD,
    });
    const channelId = (await discord.createTicketChannel.mock.results[0]!.value) as string;
    const [sentTo, body] = discord.sendTicketMessage.mock.calls[0]!;
    expect(sentTo).toBe(channelId);
    expect(body.content).toBe(`<@${CUSTOMER_DISCORD}>`);
    const embed = body.embeds[0];
    expect(embed.title).toMatch(/^Tiket pesanan KRD\d{11}[A-Z0-9]{5}$/);
    expect(embed.fields.find((f: { name: string }) => f.name === "Game").value).toBe("Honkai: Star Rail");
    expect(embed.fields.find((f: { name: string }) => f.name === "Cara cek status pesanan").value).toContain(
      "https://rakoon.example.id/cek-pesanan",
    );
    expect(embed.fields.find((f: { name: string }) => f.name === "Pesan dari admin").value).toBe("Silakan kirim data login di sini.");
    expect(await accountRow(accountA)).toMatchObject({ discordTicketId: channelId, ticketClosedAt: null });

    await expect(openTicket(accountA, {})).rejects.toThrow("sudah punya tiket");
  });

  it("pesan sambutan gagal -> tiket tetap tersimpan dengan peringatan", async () => {
    discord.sendTicketMessage.mockRejectedValueOnce(new ServiceError("Terkena rate limit Discord."));
    const result = await openTicket(accountB, {});
    expect(result.warning).toContain("rate limit");
    expect((await accountRow(accountB)).discordTicketId).not.toBeNull();
  });

  it("gagal membuat channel -> tidak ada yang disimpan", async () => {
    const other = await createOrder(2, order("300000000000000002", "0899 7777 8888"));
    const accountId = (await getOrderDetail(other.orderId))!.accounts[0]!.orderAccountId;
    discord.createTicketChannel.mockRejectedValueOnce(new ServiceError("Pelanggan belum bergabung ke server Discord toko."));
    await expect(openTicket(accountId, {})).rejects.toThrow("belum bergabung");
    expect((await accountRow(accountId)).discordTicketId).toBeNull();
  });

  it("broadcast ke tiket terpilih; kegagalan satu tiket tidak menghentikan yang lain", async () => {
    discord.sendTicketMessage.mockResolvedValueOnce("ok").mockRejectedValueOnce(new ServiceError("Bot kekurangan izin."));
    const result = await broadcastToTickets(orderId, {
      message: "Progres hari ini selesai.",
      mention: false,
      orderAccountIds: [accountA, accountB],
    });
    expect(result.sent).toHaveLength(1);
    expect(result.failed).toEqual([{ accountLabel: expect.any(String), error: "Bot kekurangan izin." }]);
    const [, firstBody] = discord.sendTicketMessage.mock.calls[0]!;
    expect(firstBody.embeds[0].description).toBe("Progres hari ini selesai.");
    expect(firstBody.content).toBeUndefined();

    await sendToItemTicket(detailA, { message: "Daily 15 December 2026: selesai", mention: true });
    const [lastTo, lastBody] = discord.sendTicketMessage.mock.lastCall!;
    expect(lastTo).toBe((await accountRow(accountA)).discordTicketId);
    expect(lastBody.embeds[0].description).toBe("Daily 15 December 2026: selesai");
    expect(lastBody.content).toBe(`<@${CUSTOMER_DISCORD}>`);
    await expect(broadcastToTickets(orderId, { message: " ", orderAccountIds: [accountA] })).rejects.toThrow("wajib diisi");
  });

  it("tutup tiket menghapus channel dan mengisi ticket_closed_at; bisa dibuka lagi", async () => {
    const channelId = (await accountRow(accountA)).discordTicketId!;
    await closeTicket(accountA);
    expect(discord.deleteTicketChannel).toHaveBeenCalledWith(channelId);
    expect((await accountRow(accountA)).ticketClosedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    await expect(closeTicket(accountA)).rejects.toThrow("tidak punya tiket");
    await expect(sendToItemTicket(detailA, { message: "x" })).rejects.toThrow("tidak punya tiket");
    await expect(broadcastToTickets(orderId, { message: "x", orderAccountIds: [accountA] })).rejects.toThrow(
      "Tidak ada tiket terbuka",
    );

    await openTicket(accountA, {});
    expect((await accountRow(accountA)).ticketClosedAt).toBeNull();
  });

  it("order tanpa Discord User ID tidak bisa dibuatkan tiket", async () => {
    const other = await createOrder(2, order("", "0899 1212 3434"));
    const accountId = (await getOrderDetail(other.orderId))!.accounts[0]!.orderAccountId;
    await expect(openTicket(accountId, {})).rejects.toThrow("Discord User ID order ini belum diisi");
    expect(discord.createTicketChannel).not.toHaveBeenCalled();
  });

  it("tiket memakai akun Discord order, bukan default pelanggan; User ID terkunci selama tiket terbuka", async () => {
    const wa = "0899 4545 6767";
    const ORDER_DISCORD = "300000000000000009";
    await createOrder(2, order(CUSTOMER_DISCORD, wa)); // default pelanggan = CUSTOMER_DISCORD
    const other = await createOrder(2, order(ORDER_DISCORD, wa, false)); // order ini pakai akun lain
    const accountId = (await getOrderDetail(other.orderId))!.accounts[0]!.orderAccountId;

    await openTicket(accountId, {});
    expect(discord.createTicketChannel).toHaveBeenCalledWith(expect.objectContaining({ customerDiscordId: ORDER_DISCORD }));
    expect(discord.sendTicketMessage.mock.calls[0]![1].content).toBe(`<@${ORDER_DISCORD}>`);

    const info = { discordUsername: "lain", estimatedCompletion: "", notes: "" };
    await expect(updateOrderInfo(other.orderId, { ...info, discordUserId: CUSTOMER_DISCORD })).rejects.toThrow(
      "tiket terbuka",
    );
    await updateOrderInfo(other.orderId, { ...info, discordUserId: ORDER_DISCORD }); // ganti username saja boleh
    await closeTicket(accountId);
    await updateOrderInfo(other.orderId, { ...info, discordUserId: CUSTOMER_DISCORD });
    expect((await getOrderDetail(other.orderId))!.discordUserId).toBe(CUSTOMER_DISCORD);
  });
});
