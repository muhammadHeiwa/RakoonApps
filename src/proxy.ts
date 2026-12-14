import { unsealData } from "iron-session";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionOptions, SESSION_COOKIE, type SessionData } from "@/server/auth/session-config";

/**
 * Lapisan pertama proteksi /admin/*: tanpa session valid -> ke halaman login.
 * Pemeriksaan penuh (admin masih aktif, role) tetap di requireAdmin()/requireOwner().
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  const sealed = request.cookies.get(SESSION_COOKIE)?.value;
  if (sealed) {
    try {
      const options = getSessionOptions();
      const data = await unsealData<Partial<SessionData>>(sealed, {
        password: options.password,
        ttl: options.ttl,
      });
      if (data.adminId) return NextResponse.next();
    } catch {
      // cookie rusak/kedaluwarsa -> anggap belum login
    }
  }

  const loginUrl = new URL("/admin/login", request.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*"],
};
