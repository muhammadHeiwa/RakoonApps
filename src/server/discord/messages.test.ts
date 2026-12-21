import { describe, expect, it } from "vitest";
import {
  adminOrderUrl,
  buildNewOrderNotification,
  buildUpdateMessage,
  buildWelcomeMessage,
  EMBED_COLOR_PRIMARY,
  escapeMarkdown,
  orderCheckUrl,
} from "./messages";

const CHECK = "https://rakoon.example.id/cek-pesanan";

describe("orderCheckUrl", () => {
  it("membentuk URL cek pesanan dari DOMAIN_URL", () => {
    expect(orderCheckUrl("https://rakoon.example.id")).toBe(CHECK);
    expect(orderCheckUrl("https://rakoon.example.id/")).toBe(CHECK);
    expect(orderCheckUrl(" https://rakoon.example.id/apa ")).toBe(CHECK);
    expect(orderCheckUrl("")).toBeNull();
    expect(orderCheckUrl(undefined)).toBeNull();
    expect(orderCheckUrl("bukan url")).toBeNull();
    expect(orderCheckUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("buildWelcomeMessage", () => {
  const base = {
    orderCode: "KRD20261213001ANB9P",
    accountLabel: "Akun 1",
    gameName: "Honkai: Star Rail",
    customerDiscordId: "300000000000000001",
    checkUrl: CHECK,
  };

  it("men-tag pelanggan, berisi kode order, langkah cek pesanan, dan tombol link", () => {
    const body = buildWelcomeMessage(base);
    expect(body.content).toBe("<@300000000000000001>");
    expect(body.allowed_mentions).toEqual({ parse: [], users: ["300000000000000001"] });

    const embed = body.embeds![0]!;
    expect(embed.color).toBe(EMBED_COLOR_PRIMARY);
    expect(embed.title).toContain("KRD20261213001ANB9P");
    expect(embed.url).toBe(CHECK);
    const steps = embed.fields!.find((f) => f.name === "Cara cek status pesanan")!.value;
    expect(steps).toContain(`[halaman Cek pesanan](${CHECK})`);
    expect(steps).toContain("`KRD20261213001ANB9P`");
    expect(steps).toContain("UID game utama");
    expect(embed.fields!.some((f) => f.name === "Pesan dari admin")).toBe(false);

    const button = (body.components![0] as { components: { url: string; label: string }[] }).components[0]!;
    expect(button).toMatchObject({ url: CHECK, label: "Cek status pesanan" });
  });

  it("pesan tambahan admin masuk field; tanpa DOMAIN_URL tidak ada link/tombol", () => {
    const body = buildWelcomeMessage({ ...base, checkUrl: null, note: "Kirim data login di sini ya." });
    const embed = body.embeds![0]!;
    expect(embed.url).toBeUndefined();
    expect(body.components).toBeUndefined();
    expect(embed.fields!.find((f) => f.name === "Pesan dari admin")?.value).toBe("Kirim data login di sini ya.");
  });
});

describe("buildUpdateMessage", () => {
  it("membungkus pesan admin apa adanya; mention opsional", () => {
    const withTag = buildUpdateMessage({
      orderCode: "KRD20261213001ANB9P",
      accountLabel: "Akun 1",
      message: "Daily hari ini selesai @everyone",
      mentionUserId: "300000000000000001",
      checkUrl: CHECK,
    });
    expect(withTag.embeds![0]!.description).toBe("Daily hari ini selesai @everyone");
    expect(withTag.allowed_mentions).toEqual({ parse: [], users: ["300000000000000001"] });

    const noTag = buildUpdateMessage({
      orderCode: "KRD20261213001ANB9P",
      accountLabel: "Akun 1",
      message: "Info",
      mentionUserId: null,
      checkUrl: null,
    });
    expect(noTag.content).toBeUndefined();
    expect(noTag.allowed_mentions).toEqual({ parse: [], users: [] });
  });
});

describe("buildNewOrderNotification", () => {
  const base = {
    orderCode: "KRD20261221001ANB9P",
    customerName: "Budi *Joki*",
    discordUsername: "budi_hsr",
    gameName: "Honkai: Star Rail",
    totalPrice: "125000.00",
    orderDateLabel: "21 December 2026, 10:22:39",
    items: [
      { productName: "Daily", qty: 7 },
      { productName: "Paket Full Patch 4.8", qty: 1 },
    ],
    adminUrl: "https://rakoon.example.id/admin/orders/71",
  };

  it("berisi kode, pelanggan, item, total, dan tombol ke panel admin tanpa mention", () => {
    const body = buildNewOrderNotification(base);
    const embed = body.embeds![0]!;
    expect(embed.title).toBe("Pesanan baru: KRD20261221001ANB9P");
    expect(embed.url).toBe(base.adminUrl);
    const field = (name: string) => embed.fields!.find((f) => f.name === name)?.value;
    expect(field("Pelanggan")).toBe("Budi \\*Joki\\*");
    expect(field("Discord")).toBe("budi\\_hsr");
    expect(field("Item")).toBe("• Daily ×7\n• Paket Full Patch 4.8 ×1");
    expect(field("Total")).toBe("Rp125.000");
    expect(body.content).toBeUndefined();
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(JSON.stringify(body.components)).toContain(base.adminUrl);
  });

  it("tanpa DOMAIN_URL tidak ada link; item panjang diringkas di bawah 1024 karakter", () => {
    const items = Array.from({ length: 80 }, (_, i) => ({ productName: `Produk panjang nomor ${i + 1}`, qty: 1 }));
    const body = buildNewOrderNotification({ ...base, adminUrl: null, discordUsername: null, items });
    const embed = body.embeds![0]!;
    expect(embed.url).toBeUndefined();
    expect(body.components).toBeUndefined();
    const itemText = embed.fields!.find((f) => f.name === "Item")!.value;
    expect(itemText.length).toBeLessThanOrEqual(1024);
    expect(itemText).toMatch(/… dan \d+ lainnya$/);
    expect(embed.fields!.find((f) => f.name === "Discord")!.value).toBe("-");
  });
});

describe("adminOrderUrl & escapeMarkdown", () => {
  it("membentuk link admin hanya dari URL http(s)", () => {
    expect(adminOrderUrl("https://rakoon.example.id/", 5)).toBe("https://rakoon.example.id/admin/orders/5");
    expect(adminOrderUrl("", 5)).toBeNull();
    expect(adminOrderUrl("javascript:alert(1)", 5)).toBeNull();
  });
  it("meng-escape markdown Discord", () => {
    expect(escapeMarkdown("a_b*c~d`e|f")).toBe("a\\_b\\*c\\~d\\`e\\|f");
  });
});
