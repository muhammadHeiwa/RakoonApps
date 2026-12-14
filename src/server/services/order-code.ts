import "server-only";
import { randomInt } from "node:crypto";
import { desc, like } from "drizzle-orm";
import { formatDateData } from "@/lib/format";
import type { Tx } from "@/server/db";
import { tbOrder } from "@/server/db/schema";
import { ServiceError } from "./errors";

const PREFIX = "KRD";
const RANDOM_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** 5 karakter acak A-Z0-9 dari crypto (bukan Math.random). */
export function randomOrderSuffix(length = 5): string {
  let result = "";
  for (let i = 0; i < length; i++) result += RANDOM_ALPHABET[randomInt(RANDOM_ALPHABET.length)];
  return result;
}

/** Bagian tetap kode untuk tanggal Jakarta: "KRD20261213". */
export function orderCodeDatePrefix(now: Date): string {
  return `${PREFIX}${formatDateData(now).replaceAll("-", "")}`;
}

/** Ambil urutan 3 digit dari kode order ("KRD20261213001ANB9P" -> 1). */
export function parseOrderSequence(code: string): number {
  return Number(code.slice(PREFIX.length + 8, PREFIX.length + 11));
}

/**
 * KRD{yyyymmdd}{urutan hari itu 3 digit}{5 acak}, mis. KRD20261213001ANB9P.
 * Dipanggil di dalam transaksi: baris kode terakhir hari itu dikunci (FOR UPDATE, termasuk
 * gap lock pada index UNIQUE) sehingga order bersamaan menunggu. Bila tetap bentrok UNIQUE,
 * pemanggil mengulang transaksi.
 */
export async function generateOrderCode(tx: Tx, now: Date): Promise<string> {
  const prefix = orderCodeDatePrefix(now);
  const [last] = await tx
    .select({ orderCode: tbOrder.orderCode })
    .from(tbOrder)
    .where(like(tbOrder.orderCode, `${prefix}%`))
    .orderBy(desc(tbOrder.orderCode))
    .limit(1)
    .for("update");
  const next = (last ? parseOrderSequence(last.orderCode) : 0) + 1;
  if (next > 999) throw new ServiceError("Urutan order hari ini sudah mencapai 999.");
  return `${prefix}${String(next).padStart(3, "0")}${randomOrderSuffix()}`;
}
