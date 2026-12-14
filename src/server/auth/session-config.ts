import type { SessionOptions } from "iron-session";
import type { AdminRole } from "@/lib/constants";

export type SessionData = {
  adminId: number;
  username: string;
  adminName: string;
  role: AdminRole;
};

export const SESSION_COOKIE = "rakoon_session";

export function getSessionOptions(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET wajib diisi, minimal 32 karakter.");
  }
  return {
    password,
    cookieName: SESSION_COOKIE,
    ttl: 60 * 60 * 12, // 12 jam
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  };
}
