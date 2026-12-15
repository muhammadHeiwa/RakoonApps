"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// "Cek pesanan" ditambahkan bersama fitur 5.
const LINKS = [{ href: "/", label: "Pricelist" }];

export function PublicNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu utama" className="flex gap-1">
      {LINKS.map((link) => {
        const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium",
              active ? "bg-primary-soft text-primary" : "text-foreground hover:bg-muted",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
