import "server-only";
import { and, eq } from "drizzle-orm";
import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/server/db";
import { tbAdmin } from "@/server/db/schema";
import { getSessionOptions, type SessionData } from "./session-config";

export async function getSession() {
  return getIronSession<Partial<SessionData>>(await cookies(), getSessionOptions());
}

/**
 * Admin yang sedang login, dicek ulang ke DB (admin nonaktif langsung ditolak).
 * Di-cache per request.
 */
export const getCurrentAdmin = cache(async (): Promise<SessionData | null> => {
  const session = await getSession();
  if (!session.adminId) return null;
  const [admin] = await db
    .select({
      adminId: tbAdmin.adminId,
      username: tbAdmin.username,
      adminName: tbAdmin.adminName,
      role: tbAdmin.role,
    })
    .from(tbAdmin)
    .where(and(eq(tbAdmin.adminId, session.adminId), eq(tbAdmin.isActive, 1)))
    .limit(1);
  return admin ?? null;
});

/** Wajib dipanggil di setiap halaman admin dan Server Action admin. */
export async function requireAdmin(): Promise<SessionData> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** Khusus owner (dashboard). */
export async function requireOwner(): Promise<SessionData> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") redirect("/admin");
  return admin;
}
