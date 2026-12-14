import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/session";
import type { SessionData } from "@/server/auth/session-config";
import { ServiceError } from "@/server/services/errors";

/** Ubah ZodError menjadi { path: pesan } untuk ditampilkan di form. */
export function zodFieldErrors(error: ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    result[key] ??= issue.message;
  }
  return result;
}

/**
 * Pembungkus Server Action admin:
 * - wajib login (requireAdmin),
 * - ServiceError / ZodError -> pesan untuk admin,
 * - error lain -> pesan umum (detail hanya di log server, tanpa data sensitif).
 */
export async function adminAction<T = undefined>(
  fn: (admin: SessionData) => Promise<ActionResult<T> | void>,
): Promise<ActionResult<T>> {
  try {
    const admin = await requireAdmin();
    return (await fn(admin)) ?? { ok: true };
  } catch (err) {
    unstable_rethrow(err); // redirect()/notFound() milik Next harus diteruskan
    if (err instanceof ZodError) {
      const fieldErrors = zodFieldErrors(err);
      return { ok: false, error: Object.values(fieldErrors)[0] ?? "Data tidak valid.", fieldErrors };
    }
    if (err instanceof ServiceError) return { ok: false, error: err.message };
    console.error("[adminAction]", err instanceof Error ? `${err.name}: ${err.message}` : "unknown error");
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}
