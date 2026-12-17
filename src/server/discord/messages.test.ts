import { describe, expect, it } from "vitest";
import { buildUpdateMessage, buildWelcomeMessage, EMBED_COLOR_PRIMARY, orderCheckUrl } from "./messages";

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
    expect(steps).toContain("nomor WhatsApp atau email");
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
