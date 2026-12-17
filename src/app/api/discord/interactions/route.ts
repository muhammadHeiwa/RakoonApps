import { after } from "next/server";
import { handleInteraction } from "@/server/discord/interactions";

/**
 * Interactions Endpoint Discord (isi URL ini di Developer Portal > General Information).
 * Publik, tetapi setiap permintaan wajib bertanda tangan Discord (diverifikasi di handleInteraction).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // Body mentah dibaca sebelum di-parse: tanda tangan dihitung dari teks persis ini.
  const body = await request.text();
  return handleInteraction(
    {
      body,
      signature: request.headers.get("x-signature-ed25519"),
      timestamp: request.headers.get("x-signature-timestamp"),
    },
    { schedule: (task) => after(task) },
  );
}
