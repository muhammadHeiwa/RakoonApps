import { getCurrentAdmin } from "@/server/auth/session";
import { getSubmissionProof } from "@/server/services/payment-submission";

/** Bukti yang dikirim pelanggan dan belum dikonfirmasi: hanya untuk admin yang login. */
export async function GET(_request: Request, { params }: { params: Promise<{ submissionId: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });

  const submissionId = Number((await params).submissionId);
  const proof = Number.isInteger(submissionId) && submissionId > 0 ? await getSubmissionProof(submissionId) : null;
  if (!proof) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(proof), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(proof.length),
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="bukti-pelanggan-${submissionId}.webp"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
