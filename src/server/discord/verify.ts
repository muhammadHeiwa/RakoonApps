/**
 * Verifikasi tanda tangan Interactions Endpoint Discord (Ed25519) dengan node:crypto, tanpa dependensi.
 * Pesan yang ditandatangani = header X-Signature-Timestamp + body mentah.
 * https://discord.com/developers/docs/interactions/overview#setting-up-an-endpoint-validating-security-request-headers
 */
import { createPublicKey, verify, type KeyObject } from "node:crypto";

/** Permintaan yang lebih tua (atau lebih maju) dari 5 menit ditolak untuk mencegah replay. */
export const MAX_TIMESTAMP_SKEW_SECONDS = 5 * 60;

const HEX_KEY = /^[0-9a-f]{64}$/i;
const HEX_SIGNATURE = /^[0-9a-f]{128}$/i;
const TIMESTAMP = /^\d{1,12}$/;

const keyCache = new Map<string, KeyObject>();

/** Public key aplikasi (hex 32 byte dari Developer Portal) -> KeyObject lewat JWK OKP/Ed25519. Null bila tidak valid. */
export function publicKeyFromHex(hex: string | undefined | null): KeyObject | null {
  if (!hex || !HEX_KEY.test(hex)) return null;
  const cached = keyCache.get(hex);
  if (cached) return cached;
  try {
    const key = createPublicKey({
      key: { kty: "OKP", crv: "Ed25519", x: Buffer.from(hex, "hex").toString("base64url") },
      format: "jwk",
    });
    keyCache.set(hex, key);
    return key;
  } catch {
    return null;
  }
}

export type SignatureInput = {
  body: string;
  signature: string | null;
  timestamp: string | null;
  publicKey: KeyObject;
  /** Detik Unix saat ini (bisa diinjeksi untuk tes). */
  nowSeconds?: number;
};

/** True hanya bila header lengkap, timestamp segar, dan tanda tangan cocok. */
export function verifyDiscordSignature({
  body,
  signature,
  timestamp,
  publicKey,
  nowSeconds = Math.floor(Date.now() / 1000),
}: SignatureInput): boolean {
  if (!signature || !timestamp || !HEX_SIGNATURE.test(signature) || !TIMESTAMP.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_TIMESTAMP_SKEW_SECONDS) return false;
  try {
    return verify(null, Buffer.from(timestamp + body, "utf8"), publicKey, Buffer.from(signature, "hex"));
  } catch {
    return false;
  }
}
