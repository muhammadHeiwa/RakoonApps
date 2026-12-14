"use server";

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { tbAdmin } from "@/server/db/schema";
import { checkRateLimit, hitRateLimit, resetRateLimit } from "@/server/rate-limit";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi.").max(50),
  password: z.string().min(1, "Password wajib diisi.").max(200),
});

export type LoginState = { error?: string };

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

// Hash pengganti agar waktu respons sama saat username tidak ada.
const DUMMY_HASH = "$2b$12$vc9D2.j0ETArhOuOAsuQZusHRQ0Qs9RkpxbicaZgNUajuPr2HHDU.";

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  const { username, password } = parsed.data;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `login:${ip}:${username.toLowerCase()}`;
  const limit = checkRateLimit(key, MAX_ATTEMPTS);
  if (!limit.allowed) {
    return { error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(limit.retryAfterSec / 60)} menit.` };
  }

  const [admin] = await db
    .select()
    .from(tbAdmin)
    .where(and(eq(tbAdmin.username, username), eq(tbAdmin.isActive, 1)))
    .limit(1);

  const valid = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH).catch(() => false);
  if (!admin || !valid) {
    hitRateLimit(key, WINDOW_MS);
    return { error: "Username atau password salah." };
  }

  resetRateLimit(key);
  const session = await getSession();
  session.adminId = admin.adminId;
  session.username = admin.username;
  session.adminName = admin.adminName;
  session.role = admin.role;
  await session.save();

  redirect("/admin");
}

export async function logoutAction() {
  const session = await getSession();
  session.destroy();
  redirect("/admin/login");
}
