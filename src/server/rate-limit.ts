import "server-only";

/**
 * Rate limit sederhana di memori (1 proses Node di VPS, cukup untuk skala ini).
 * Dipakai untuk login admin dan nanti cek pesanan publik.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, limit: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  const allowed = bucket.count < limit;
  return { allowed, retryAfterSec: allowed ? 0 : Math.ceil((bucket.resetAt - now) / 1000) };
}

export function hitRateLimit(key: string, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    bucket.count += 1;
  }
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}
