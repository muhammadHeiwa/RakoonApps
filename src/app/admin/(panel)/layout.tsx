import { LogOutIcon } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { requireAdmin } from "@/server/auth/session";
import { logoutAction } from "../login/actions";
import { AdminNav } from "./admin-nav";
import { MobileNav } from "./mobile-nav";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-glass-border bg-glass-strong backdrop-blur-xl backdrop-saturate-150 lg:flex">
        <Link href="/admin" className="px-5 py-4">
          <BrandLogo />
        </Link>
        <div className="flex-1 overflow-y-auto pb-4">
          <AdminNav role={admin.role} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-glass-border bg-glass-strong px-4 backdrop-blur-xl backdrop-saturate-150">
          <MobileNav role={admin.role} />
          <div className="ml-auto flex items-center gap-1">
            <span className="mr-2 hidden text-sm text-muted-foreground sm:inline">
              {admin.adminName} · {admin.role === "owner" ? "Owner" : "Admin"}
            </span>
            <ThemeToggle initialTheme={theme} />
            <form action={logoutAction}>
              <Button type="submit" variant="ghost" size="icon" aria-label="Keluar" title="Keluar">
                <LogOutIcon />
              </Button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
