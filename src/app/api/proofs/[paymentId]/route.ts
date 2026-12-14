import { getCurrentAdmin } from "@/server/auth/session";
import { getProofFile } from "@/server/services/payment";

/** Bukti pembayaran: hanya untuk admin yang login. File tidak pernah ada di public/. */
export async function GET(_request: Request, { params }: { params: Promise<{ paymentId: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });

  const paymentId = Number((await params).paymentId);
  if (!Number.isInteger(paymentId) || paymentId <= 0) return new Response("Not found", { status: 404 });

  const proof = await getProofFile(paymentId);
  if (proof.status === "not_found" || proof.status === "missing") return new Response("Not found", { status: 404 });
  if (proof.status === "deleted") return new Response("Bukti sudah dihapus (retensi 40 hari).", { status: 410 });

  return new Response(new Uint8Array(proof.data), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(proof.data.length),
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="bukti-${paymentId}.webp"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
