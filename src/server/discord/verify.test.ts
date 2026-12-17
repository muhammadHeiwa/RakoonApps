import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MAX_TIMESTAMP_SKEW_SECONDS, publicKeyFromHex, verifyDiscordSignature } from "./verify";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
/** Public key dalam format Developer Portal: hex 32 byte. */
const publicKeyHex = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url").toString("hex");
const key = publicKeyFromHex(publicKeyHex)!;

const NOW = 1_800_000_000;
const body = JSON.stringify({ type: 1 });
const signed = (timestamp: string, payload = body) =>
  sign(null, Buffer.from(timestamp + payload), privateKey).toString("hex");

describe("publicKeyFromHex", () => {
  it("menerima hex 64 karakter, menolak selain itu", () => {
    expect(key).not.toBeNull();
    expect(publicKeyFromHex("")).toBeNull();
    expect(publicKeyFromHex("abc")).toBeNull();
    expect(publicKeyFromHex("z".repeat(64))).toBeNull();
  });
});

describe("verifyDiscordSignature", () => {
  const timestamp = String(NOW);
  const valid = { body, signature: signed(timestamp), timestamp, publicKey: key, nowSeconds: NOW };

  it("tanda tangan valid lolos", () => {
    expect(verifyDiscordSignature(valid)).toBe(true);
  });

  it("body diubah -> gagal", () => {
    expect(verifyDiscordSignature({ ...valid, body: JSON.stringify({ type: 2 }) })).toBe(false);
    expect(verifyDiscordSignature({ ...valid, body: `${body} ` })).toBe(false);
  });

  it("timestamp lebih tua / lebih maju dari 5 menit -> gagal walau tanda tangannya benar", () => {
    const old = String(NOW - MAX_TIMESTAMP_SKEW_SECONDS - 1);
    expect(verifyDiscordSignature({ ...valid, timestamp: old, signature: signed(old) })).toBe(false);
    const future = String(NOW + MAX_TIMESTAMP_SKEW_SECONDS + 1);
    expect(verifyDiscordSignature({ ...valid, timestamp: future, signature: signed(future) })).toBe(false);
    const recent = String(NOW - MAX_TIMESTAMP_SKEW_SECONDS);
    expect(verifyDiscordSignature({ ...valid, timestamp: recent, signature: signed(recent) })).toBe(true);
  });

  it("timestamp ditukar setelah ditandatangani -> gagal", () => {
    expect(verifyDiscordSignature({ ...valid, timestamp: String(NOW - 1) })).toBe(false);
  });

  it("header kosong atau rusak -> gagal", () => {
    expect(verifyDiscordSignature({ ...valid, signature: null })).toBe(false);
    expect(verifyDiscordSignature({ ...valid, timestamp: null })).toBe(false);
    expect(verifyDiscordSignature({ ...valid, signature: "" })).toBe(false);
    expect(verifyDiscordSignature({ ...valid, signature: "zz".repeat(64) })).toBe(false);
    expect(verifyDiscordSignature({ ...valid, timestamp: "abc" })).toBe(false);
  });

  it("kunci lain -> gagal", () => {
    const other = generateKeyPairSync("ed25519").publicKey;
    expect(verifyDiscordSignature({ ...valid, publicKey: other })).toBe(false);
  });
});
