import { cookies } from "next/headers";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

// Halaman publik sementara. Pricelist + simulasi (fitur 4) dan cek pesanan (fitur 5) menyusul.
export default async function HomePage() {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="min-h-dvh">
      <div className="h-1 bg-brand-gradient" />
      <header className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-3">
        <BrandLogo />
        <ThemeToggle initialTheme={theme} />
      </header>
      <main className="mx-auto max-w-[1200px] px-4 py-16 text-center">
        <h1 className="text-[32px]">Pricelist segera hadir</h1>
        <p className="mt-2 text-muted-foreground">Halaman pricelist dan cek pesanan sedang disiapkan.</p>
      </main>
    </div>
  );
}
