import { DiscordAPIError } from "@discordjs/rest";
import { describe, expect, it } from "vitest";
import { DiscordServiceError, toDiscordServiceError } from "./client";
import { ticketChannelName } from "./tickets";

describe("ticketChannelName", () => {
  it("huruf kecil, angka, tanda hubung", () => {
    expect(ticketChannelName("KRD20261213001ANB9P", "Akun Utama #2")).toBe("krd20261213001anb9p-akun-utama-2");
    expect(ticketChannelName("KRD20261213001ANB9P", "x".repeat(200))).toHaveLength(100);
  });
});

describe("toDiscordServiceError", () => {
  const apiError = (code: number, status: number) =>
    new DiscordAPIError({ code, message: "raw" }, code, status, "POST", "https://discord.com/api/v10/x", {
      body: { content: "RAHASIA-ISI-PESAN" },
    });

  it("menerjemahkan kode Discord ke pesan jelas tanpa isi request", () => {
    const err = toDiscordServiceError(apiError(50013, 403));
    expect(err).toBeInstanceOf(DiscordServiceError);
    expect(err.message).toContain("kekurangan izin");
    expect(JSON.stringify(err) + err.message).not.toContain("RAHASIA");
    expect((toDiscordServiceError(apiError(10003, 404)) as DiscordServiceError).discordCode).toBe(10003);
    expect(toDiscordServiceError(apiError(0, 401)).message).toContain("Token bot Discord tidak valid");
    expect(toDiscordServiceError(apiError(99999, 400)).message).toContain("kode 99999");
  });
});
