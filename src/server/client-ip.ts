import "server-only";
import { headers } from "next/headers";

/**
 * IP pengunjung untuk rate limit.
 * Di produksi aplikasi berada di belakang Nginx (lihat README): Nginx menimpa `X-Real-IP`
 * dengan `$remote_addr`, jadi header itu dipercaya lebih dulu. Untuk `X-Forwarded-For`
 * diambil entri TERAKHIR (ditambahkan Nginx), karena entri awal bisa dipalsukan pengunjung.
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const realIp = h.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = h.get("x-forwarded-for")?.split(",").map((part) => part.trim()).filter(Boolean);
  return forwarded?.at(-1) ?? "local";
}
