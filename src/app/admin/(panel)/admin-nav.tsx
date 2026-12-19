"use client";

import {
  BoxesIcon,
  ClipboardListIcon,
  FileSpreadsheetIcon,
  Gamepad2Icon,
  LayoutDashboardIcon,
  PlusSquareIcon,
  ShieldIcon,
  StarIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AdminRole } from "@/lib/constants";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon; ownerOnly?: boolean; soon?: boolean };
type NavGroup = { title?: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboardIcon, ownerOnly: true },
      { href: "/admin/laporan", label: "Laporan", icon: FileSpreadsheetIcon, ownerOnly: true },
      { href: "/admin/orders", label: "Pesanan", icon: ClipboardListIcon },
      { href: "/admin/orders/new", label: "Input order", icon: PlusSquareIcon },
      { href: "/admin/testimoni", label: "Testimoni", icon: StarIcon },
    ],
  },
  {
    title: "Master data",
    items: [
      { href: "/admin/master/products", label: "Produk & kategori", icon: BoxesIcon },
      { href: "/admin/master/games", label: "Game & patch", icon: Gamepad2Icon },
      { href: "/admin/master/customers", label: "Pelanggan", icon: UsersIcon },
      { href: "/admin/master/admins", label: "Admin", icon: ShieldIcon, soon: true },
    ],
  },
];

/** Menu aktif = href terpanjang yang cocok (mis. /admin/orders/new tidak ikut menyalakan /admin/orders). */
function activeHref(pathname: string): string | null {
  const matches = NAV.flatMap((group) => group.items)
    .filter((item) => !item.soon && (pathname === item.href || pathname.startsWith(`${item.href}/`)))
    .map((item) => item.href);
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}

export function AdminNav({ role, onNavigate }: { role: AdminRole; onNavigate?: () => void }) {
  const pathname = usePathname();
  const currentHref = activeHref(pathname);

  return (
    <nav className="flex flex-col gap-5 px-3" aria-label="Menu admin">
      {NAV.map((group, i) => (
        <div key={group.title ?? i} className="flex flex-col gap-1">
          {group.title ? (
            <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {group.title}
            </p>
          ) : null}
          {group.items
            .filter((item) => !item.ownerOnly || role === "owner")
            .map((item) => {
              const active = item.href === currentHref;
              const Icon = item.icon;
              if (item.soon) {
                return (
                  <span
                    key={item.href}
                    className="flex items-center gap-3 rounded-control px-3 py-2 text-sm text-muted-foreground/70"
                    aria-disabled="true"
                  >
                    <Icon className="size-4" />
                    {item.label}
                    <span className="ml-auto text-[11px]">segera</span>
                  </span>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition-colors",
                    active ? "bg-primary-soft text-primary" : "text-foreground hover:bg-muted",
                  )}
                >
                  {active ? (
                    <span className="absolute inset-y-1.5 left-0 w-1 rounded-pill bg-brand-gradient" aria-hidden />
                  ) : null}
                  <Icon className="size-4" />
                  {item.label}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}
