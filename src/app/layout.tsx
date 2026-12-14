import type { Metadata } from "next";
import { Inter, Nunito } from "next/font/google";
import { cookies } from "next/headers";
import { Toaster } from "@/components/ui/sonner";
import { parseTheme, THEME_COOKIE, themeInitScript } from "@/lib/theme";
import { cn } from "@/lib/utils";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-inter" });
const nunito = Nunito({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-nunito" });

export const metadata: Metadata = {
  title: { default: "RakoonApps", template: "%s | RakoonApps" },
  description: "Jasa joki game: pricelist, simulasi harga, dan cek pesanan.",
  icons: { icon: "/brand/rakoonapps-logo.png" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html
      lang="id"
      className={cn(inter.variable, nunito.variable, theme === "dark" && "dark")}
      suppressHydrationWarning
    >
      <head>
        {/* Menerapkan tema sistem sebelum render pertama (hindari kedip). */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
