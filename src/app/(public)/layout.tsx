import { cookies } from "next/headers";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { PublicFooter } from "@/components/public-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { PublicNav } from "./public-nav";

/**
 * Kerangka halaman publik: garis gradasi brand, header (logo, menu, tema), konten maks 1200px, footer.
 * Halaman dengan bar bawah tetap (data-bottom-bar, mis. Simulasi di HP) mendapat ruang di bawah agar footer tidak tertutup.
 */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="flex min-h-dvh flex-col has-[[data-bottom-bar]]:pb-20 lg:has-[[data-bottom-bar]]:pb-0">
      <div className="h-1 bg-brand-gradient" />
      <header className="border-b border-glass-border bg-glass-strong backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-2">
          <Link href="/" className="mr-auto rounded-control" aria-label="RakoonApps - beranda">
            <BrandLogo />
          </Link>
          <PublicNav />
          <ThemeToggle initialTheme={theme} className="size-11" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6">{children}</main>
      <PublicFooter />
    </div>
  );
}
