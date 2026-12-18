/**
 * Tes dispatcher Interactions Endpoint: tanda tangan, PING, defer, edit balasan, dan isi log.
 * Command yang dipakai di sini tidak menyentuh database (kode pesanan tidak valid, guild salah).
 */
import { generateKeyPairSync, sign } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { ORDER_NOT_FOUND } from "./handlers/shared";
import { handleInteraction, WRONG_GUILD, type InteractionLog } from "./interactions";

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const PUBLIC_KEY = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url").toString("hex");
const NOW_MS = 1_800_000_000_000;
const GUILD = "111111111111111111";
const ADMIN_ROLE = "222222222222222222";
const APP_ID = "333333333333333333";
const USER = "444444444444444444";
const TOKEN = "rahasia-token-interaksi";

const env = {
  DISCORD_PUBLIC_KEY: PUBLIC_KEY,
  DISCORD_APPLICATION_ID: APP_ID,
  DISCORD_GUILD_ID: GUILD,
  DISCORD_ADMIN_ROLE_ID: ADMIN_ROLE,
};

function signedRequest(payload: unknown, timestamp = String(NOW_MS / 1000)) {
  const body = JSON.stringify(payload);
  return { body, timestamp, signature: sign(null, Buffer.from(timestamp + body), privateKey).toString("hex") };
}

function setup() {
  const tasks: (() => Promise<void>)[] = [];
  const logs: InteractionLog[] = [];
  const fetchImpl = vi.fn(async () => new Response(null, { status: 200 }));
  const deps = {
    env,
    schedule: (task: () => Promise<void>) => tasks.push(task),
    fetchImpl: fetchImpl as unknown as typeof fetch,
    nowMs: () => NOW_MS,
    today: () => "2026-12-17",
    log: (entry: InteractionLog) => logs.push(entry),
  };
  return { tasks, logs, fetchImpl, deps };
}

const command = (name: string, options: { name: string; value: string }[] = [], guildId = GUILD) => ({
  type: 2,
  token: TOKEN,
  guild_id: guildId,
  channel_id: "555555555555555555",
  member: { user: { id: USER }, roles: [] },
  data: { name, options },
});

describe("handleInteraction", () => {
  it("PING dibalas PONG", async () => {
    const { deps } = setup();
    const response = await handleInteraction(signedRequest({ type: 1 }), deps);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ type: 1 });
  });

  it("tanda tangan salah, header kosong, atau timestamp lama -> 401 tanpa isi", async () => {
    const { deps, logs } = setup();
    const valid = signedRequest({ type: 1 });
    for (const request of [
      { ...valid, body: JSON.stringify({ type: 2 }) },
      { ...valid, signature: null },
      { ...valid, timestamp: null },
      signedRequest({ type: 1 }, String(NOW_MS / 1000 - 301)),
    ]) {
      const response = await handleInteraction(request, deps);
      expect(response.status).toBe(401);
      expect(await response.text()).toBe("");
    }
    expect(logs.every((log) => log.result === "invalid_signature")).toBe(true);
  });

  it("env belum diisi -> 401", async () => {
    const { deps, logs } = setup();
    const response = await handleInteraction(signedRequest({ type: 1 }), { ...deps, env: {} });
    expect(response.status).toBe(401);
    expect(logs[0]?.result).toBe("not_configured");
  });

  it("command dibalas deferred ephemeral, lalu hasil dikirim lewat PATCH @original", async () => {
    const { deps, tasks, fetchImpl, logs } = setup();
    const response = await handleInteraction(signedRequest(command("cek-pesanan", [{ name: "kode", value: "??" }])), deps);
    expect(await response.json()).toEqual({ type: 5, data: { flags: 64 } });
    expect(fetchImpl).not.toHaveBeenCalled(); // belum dikirim sebelum respons awal

    expect(tasks).toHaveLength(1);
    await tasks[0]!();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://discord.com/api/v10/webhooks/${APP_ID}/${TOKEN}/messages/@original`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      content: ORDER_NOT_FOUND,
      embeds: [],
      allowed_mentions: { parse: [] },
    });
    expect(logs).toEqual([
      { event: "discord_interaction", kind: "command", command: "cek-pesanan", userId: USER, result: "ok", ms: 0 },
    ]);
  });

  it("/pricelist publik: deferred tanpa flag ephemeral", async () => {
    const { deps } = setup();
    const response = await handleInteraction(signedRequest(command("pricelist", [{ name: "kategori", value: "x" }])), deps);
    expect(await response.json()).toEqual({ type: 5, data: {} });
  });

  it("/gacha publik: deferred tanpa flag ephemeral, balasan tanpa ping", async () => {
    const { tasks, logs, fetchImpl, deps } = setup();
    const response = await handleInteraction(signedRequest(command("gacha")), deps);
    expect(await response.json()).toEqual({ type: 5, data: {} });
    await tasks[0]!();
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).allowed_mentions).toEqual({ parse: [] });
    expect(logs.at(-1)).toMatchObject({ command: "gacha", result: "ok" });

    // tarikan kedua user yang sama: langsung ditolak (ephemeral), tanpa pekerjaan lanjutan
    const again = await handleInteraction(signedRequest(command("gacha")), deps);
    const body = await again.json();
    expect(body).toMatchObject({ type: 4, data: { flags: 64, allowed_mentions: { parse: [] } } });
    expect(body.data.content).toContain("Coba lagi <t:");
    expect(tasks).toHaveLength(1);
    expect(logs.at(-1)).toMatchObject({ command: "gacha", result: "cooldown" });
  });

  it("log tidak memuat body, opsi, atau token interaksi", async () => {
    const { deps, tasks, logs } = setup();
    await handleInteraction(signedRequest(command("cek-pesanan", [{ name: "kode", value: "KODERAHASIA" }])), deps);
    await tasks[0]!();
    const text = JSON.stringify(logs);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("KODERAHASIA");
  });

  it("gagal edit balasan dicatat sebagai error", async () => {
    const { deps, tasks, logs } = setup();
    const failing = vi.fn(async () => new Response(null, { status: 404 }));
    await handleInteraction(signedRequest(command("cek-pesanan", [{ name: "kode", value: "??" }])), {
      ...deps,
      fetchImpl: failing as unknown as typeof fetch,
    });
    await tasks[0]!();
    expect(logs[0]).toMatchObject({ result: "error", error: "DiscordWebhookError404" });
  });

  it("guild lain atau command tak dikenal dibalas langsung (ephemeral), tanpa pekerjaan lanjutan", async () => {
    const { deps, tasks } = setup();
    const other = await handleInteraction(signedRequest(command("cek-pesanan", [], "999999999999999999")), deps);
    expect(await other.json()).toEqual({
      type: 4,
      data: { content: WRONG_GUILD, flags: 64, allowed_mentions: { parse: [] } },
    });
    const unknown = await handleInteraction(signedRequest(command("hapus-semua")), deps);
    expect((await unknown.json()).type).toBe(4);
    expect(tasks).toHaveLength(0);
  });
});
