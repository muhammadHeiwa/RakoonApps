import "server-only";
/**
 * Dispatcher Interactions Endpoint Discord (slash command lewat HTTP, tanpa proses bot).
 * Lihat .claude/rules/discord.md > "Slash command (Interactions Endpoint)".
 *
 * - Tanda tangan diverifikasi dari body mentah sebelum apa pun diproses.
 * - Command dibalas "deferred" (type 5) dalam 3 detik; hasil query dikirim belakangan dengan
 *   PATCH /webhooks/{application_id}/{token}/messages/@original (token berlaku 15 menit).
 * - Body interaksi tidak pernah di-log. Log hanya: jenis, command, user id, hasil, durasi.
 */
import { z } from "zod";
import { todayJakarta } from "@/lib/format";
import { COMMAND, OPTION, type CommandName } from "./commands";
import { checkOrderCommand } from "./handlers/cek-pesanan";
import { gachaCommand, gachaPrecheck } from "./handlers/gacha";
import { pricelistAutocomplete, pricelistCommand } from "./handlers/pricelist";
import { progressCommand } from "./handlers/progres";
import type { CommandContext, CommandReply } from "./handlers/shared";
import { publicKeyFromHex, verifyDiscordSignature } from "./verify";

const DISCORD_API = "https://discord.com/api/v10";
const MAX_BODY_BYTES = 64 * 1024;

// Nilai Discord API v10.
const InteractionType = { Ping: 1, ApplicationCommand: 2, Autocomplete: 4 } as const;
const ResponseType = { Pong: 1, ChannelMessage: 4, Deferred: 5, AutocompleteResult: 8 } as const;
const EPHEMERAL = 64;
const NO_MENTIONS = { parse: [] as string[] };

export const GENERIC_ERROR = "Terjadi kesalahan saat memproses perintah. Coba lagi beberapa saat lagi.";
export const WRONG_GUILD = "Perintah ini hanya bisa dipakai di server Discord toko.";

const snowflake = z.string().regex(/^\d{17,20}$/);
const configSchema = z.object({
  DISCORD_PUBLIC_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
  DISCORD_APPLICATION_ID: snowflake,
  DISCORD_GUILD_ID: snowflake,
  DISCORD_ADMIN_ROLE_ID: snowflake,
});

const optionSchema = z.object({
  name: z.string(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  focused: z.boolean().optional(),
});
const interactionSchema = z.object({
  type: z.number().int(),
  token: z.string().optional(),
  guild_id: z.string().optional(),
  channel_id: z.string().optional(),
  channel: z.object({ id: z.string() }).optional(),
  member: z.object({ user: z.object({ id: z.string() }), roles: z.array(z.string()) }).optional(),
  user: z.object({ id: z.string() }).optional(),
  data: z.object({ name: z.string(), options: z.array(optionSchema).optional() }).optional(),
});
type Interaction = z.infer<typeof interactionSchema>;

type CommandSpec = {
  ephemeral: boolean;
  run: (ctx: CommandContext) => Promise<CommandReply>;
  /**
   * Opsional, sinkron & tanpa DB: dijalankan sebelum defer. Mengembalikan balasan → dikirim langsung
   * (type 4, ephemeral) dan command tidak dijalankan (mis. cooldown /gacha).
   */
  precheck?: (ctx: CommandContext, nowMs: number) => CommandReply | null;
};
const COMMANDS: Record<CommandName, CommandSpec> = {
  [COMMAND.checkOrder]: { ephemeral: true, run: checkOrderCommand },
  [COMMAND.pricelist]: { ephemeral: false, run: pricelistCommand },
  [COMMAND.progress]: { ephemeral: true, run: progressCommand },
  // Mini game tanpa database; publik supaya hasilnya terlihat di channel.
  [COMMAND.gacha]: { ephemeral: false, run: async (ctx) => gachaCommand(ctx), precheck: gachaPrecheck },
};
const isCommandName = (name: string): name is CommandName => Object.hasOwn(COMMANDS, name);

export type InteractionLog = {
  event: "discord_interaction";
  kind: "command" | "autocomplete" | "rejected";
  command: string | null;
  userId: string | null;
  result: "ok" | "error" | "invalid_signature" | "not_configured" | "wrong_guild" | "unknown_command" | "cooldown";
  ms: number;
  /** Nama error saja (tanpa pesan/isi), untuk diagnosis. */
  error?: string;
};

export type InteractionDeps = {
  /** Menjalankan pekerjaan setelah respons terkirim (route memakai `after` dari next/server). */
  schedule: (task: () => Promise<void>) => void;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  today?: () => string;
  log?: (entry: InteractionLog) => void;
};

export type InteractionRequest = { body: string; signature: string | null; timestamp: string | null };

const defaultLog = (entry: InteractionLog) => console.info(JSON.stringify(entry));

export async function handleInteraction(request: InteractionRequest, deps: InteractionDeps): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now;
  const log = deps.log ?? defaultLog;
  const started = nowMs();
  const reject = (result: InteractionLog["result"], status: number) => {
    log({ event: "discord_interaction", kind: "rejected", command: null, userId: null, result, ms: nowMs() - started });
    return new Response(null, { status });
  };

  const parsedConfig = configSchema.safeParse(env);
  if (!parsedConfig.success) return reject("not_configured", 401);
  const config = parsedConfig.data;

  if (Buffer.byteLength(request.body, "utf8") > MAX_BODY_BYTES) return reject("invalid_signature", 401);
  const publicKey = publicKeyFromHex(config.DISCORD_PUBLIC_KEY);
  if (
    !publicKey ||
    !verifyDiscordSignature({
      body: request.body,
      signature: request.signature,
      timestamp: request.timestamp,
      publicKey,
      nowSeconds: Math.floor(nowMs() / 1000),
    })
  ) {
    return reject("invalid_signature", 401);
  }

  let interaction: Interaction;
  try {
    interaction = interactionSchema.parse(JSON.parse(request.body));
  } catch {
    return new Response(null, { status: 400 });
  }

  if (interaction.type === InteractionType.Ping) return Response.json({ type: ResponseType.Pong });

  const commandName = interaction.data?.name ?? null;
  const userId = interaction.member?.user.id ?? interaction.user?.id ?? null;
  const finish = (kind: InteractionLog["kind"], result: InteractionLog["result"], error?: string) =>
    log({ event: "discord_interaction", kind, command: commandName, userId, result, ms: nowMs() - started, ...(error ? { error } : {}) });

  if (interaction.type === InteractionType.Autocomplete) {
    const choices = await autocomplete(interaction, config.DISCORD_GUILD_ID).catch((err: unknown) => {
      finish("autocomplete", "error", errorName(err));
      return null;
    });
    if (choices) finish("autocomplete", "ok");
    return Response.json({ type: ResponseType.AutocompleteResult, data: { choices: choices ?? [] } });
  }

  if (interaction.type !== InteractionType.ApplicationCommand || !commandName || !interaction.token || !userId) {
    return new Response(null, { status: 400 });
  }

  if (interaction.guild_id !== config.DISCORD_GUILD_ID) {
    finish("command", "wrong_guild");
    return Response.json({
      type: ResponseType.ChannelMessage,
      data: { content: WRONG_GUILD, flags: EPHEMERAL, allowed_mentions: NO_MENTIONS },
    });
  }
  if (!isCommandName(commandName)) {
    finish("command", "unknown_command");
    return Response.json({
      type: ResponseType.ChannelMessage,
      data: { content: "Perintah tidak dikenal.", flags: EPHEMERAL, allowed_mentions: NO_MENTIONS },
    });
  }

  const spec = COMMANDS[commandName];
  const ctx: CommandContext = {
    userId,
    isAdmin: interaction.member?.roles.includes(config.DISCORD_ADMIN_ROLE_ID) ?? false,
    channelId: interaction.channel_id ?? interaction.channel?.id ?? null,
    options: optionValues(interaction),
    today: (deps.today ?? todayJakarta)(),
    domainUrl: env.DOMAIN_URL?.trim() || null,
  };

  const blocked = spec.precheck?.(ctx, nowMs());
  if (blocked) {
    finish("command", "cooldown");
    return Response.json({
      type: ResponseType.ChannelMessage,
      data: { content: blocked.content ?? "", embeds: blocked.embeds ?? [], flags: EPHEMERAL, allowed_mentions: NO_MENTIONS },
    });
  }

  const token = interaction.token;
  const fetchImpl = deps.fetchImpl ?? fetch;

  deps.schedule(async () => {
    let reply: CommandReply;
    let error: string | undefined;
    try {
      reply = await spec.run(ctx);
    } catch (err) {
      error = errorName(err);
      reply = { content: GENERIC_ERROR };
    }
    try {
      await editOriginalReply(fetchImpl, config.DISCORD_APPLICATION_ID, token, reply);
    } catch (err) {
      error ??= errorName(err);
    }
    finish("command", error ? "error" : "ok", error);
  });

  return Response.json({ type: ResponseType.Deferred, data: spec.ephemeral ? { flags: EPHEMERAL } : {} });
}

function optionValues(interaction: Interaction): Record<string, string> {
  return Object.fromEntries((interaction.data?.options ?? []).map((option) => [option.name, String(option.value ?? "")]));
}

async function autocomplete(interaction: Interaction, guildId: string) {
  if (interaction.guild_id !== guildId) return [];
  if (interaction.data?.name !== COMMAND.pricelist) return [];
  const focused = interaction.data.options?.find((option) => option.focused);
  if (!focused || focused.name !== OPTION.category) return [];
  return pricelistAutocomplete(String(focused.value ?? ""));
}

/** Ganti balasan "sedang berpikir..." dengan hasil command. Tidak memakai bot token. */
export async function editOriginalReply(
  fetchImpl: typeof fetch,
  applicationId: string,
  token: string,
  reply: CommandReply,
): Promise<void> {
  const response = await fetchImpl(
    `${DISCORD_API}/webhooks/${applicationId}/${encodeURIComponent(token)}/messages/@original`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: reply.content ?? "",
        embeds: reply.embeds ?? [],
        allowed_mentions: NO_MENTIONS,
      }),
    },
  );
  if (!response.ok) throw new DiscordWebhookError(response.status);
}

class DiscordWebhookError extends Error {
  constructor(status: number) {
    super(`Discord menolak edit balasan (HTTP ${status}).`);
    this.name = `DiscordWebhookError${status}`;
  }
}

const errorName = (err: unknown) => (err instanceof Error ? err.name : "UnknownError");
