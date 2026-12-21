import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: {} }));

const { orderNotifyChannelId } = await import("./order-notify");

describe("orderNotifyChannelId", () => {
  it("hanya menerima snowflake Discord; kosong = fitur mati", () => {
    expect(orderNotifyChannelId({ DISCORD_ORDER_NOTIFY_CHANNEL_ID: "1582381237484392494" })).toBe("1582381237484392494");
    expect(orderNotifyChannelId({ DISCORD_ORDER_NOTIFY_CHANNEL_ID: " 1582381237484392494 " })).toBe("1582381237484392494");
    expect(orderNotifyChannelId({ DISCORD_ORDER_NOTIFY_CHANNEL_ID: "" })).toBeNull();
    expect(orderNotifyChannelId({})).toBeNull();
    expect(orderNotifyChannelId({ DISCORD_ORDER_NOTIFY_CHANNEL_ID: "https://discord.com/api/v10/channels/1/messages" })).toBeNull();
  });
});
