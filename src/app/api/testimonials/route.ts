import { ZodError } from "zod";
import { getClientIp } from "@/server/client-ip";
import { checkRateLimit, hitRateLimit } from "@/server/rate-limit";
import { submitTestimonial, TestimonialError } from "@/server/services/testimonial";

const IP_WINDOW_MS = 60 * 1000;
const MAX_PER_IP = 5; // per menit
// Tebakan UID memakai hitungan yang sama dengan Cek pesanan (cek-pesanan/actions.ts),
// supaya route ini tidak menjadi jalan lain untuk menebak UID.
const CODE_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_PER_CODE = 5;

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Kirim testimoni pelanggan dari Cek pesanan (publik). Isi testimoni tidak pernah di-log. */
export async function POST(request: Request) {
  const ipKey = `testimonial:ip:${await getClientIp()}`;
  if (!checkRateLimit(ipKey, MAX_PER_IP).allowed) return fail(429, "Terlalu banyak percobaan. Coba lagi sebentar lagi.");
  hitRateLimit(ipKey, IP_WINDOW_MS);

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail(400, "Data tidak valid.");
  const code = "orderCode" in body ? String(body.orderCode).slice(0, 40).replace(/\s+/g, "").toUpperCase() : "";
  const codeKey = `order-check:code:${code}`;
  if (!checkRateLimit(codeKey, MAX_FAILED_PER_CODE).allowed) return fail(429, "Terlalu banyak percobaan. Coba lagi nanti.");

  try {
    await submitTestimonial(body as Parameters<typeof submitTestimonial>[0]); // divalidasi zod di service
    return Response.json({ ok: true }, { status: 201 });
  } catch (err) {
    if (err instanceof ZodError) return fail(400, err.issues[0]?.message ?? "Data tidak valid.");
    if (err instanceof TestimonialError) {
      if (err.status === 404) hitRateLimit(codeKey, CODE_WINDOW_MS);
      return fail(err.status, err.message);
    }
    // Pesan error DB bisa memuat isi komentar, jadi hanya jenis errornya yang dicatat.
    console.error("[testimonial]", err instanceof Error ? err.name : "unknown error");
    return fail(500, "Terjadi kesalahan di server. Coba lagi.");
  }
}
