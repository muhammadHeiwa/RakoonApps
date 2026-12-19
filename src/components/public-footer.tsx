import { ExternalLinkIcon, HeadsetIcon, MonitorPlayIcon, Music2Icon, UsersRoundIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { ADMIN_CONTACT, COMMUNITY_LINKS, type SiteLink } from "@/lib/site-links";
import packageJson from "../../package.json";

/** Footer halaman publik: info toko, contact person admin, dan link komunitas (sumber: lib/site-links.ts), versi aplikasi (package.json). */
export function PublicFooter() {
  return (
    <footer className="border-t border-glass-border bg-glass-strong backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-8 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <BrandLogo size={32} />
          <p className="max-w-xs text-sm text-muted-foreground">
            Jasa joki game yang rapi dan bisa dipercaya. Cek harga di pricelist, pantau pesanan lewat cek pesanan.
          </p>
          <nav aria-label="Menu footer" className="flex flex-wrap gap-x-4 text-sm">
            <Link href="/" className="inline-flex min-h-11 items-center text-primary hover:underline">
              Pricelist
            </Link>
            <Link href="/cek-pesanan" className="inline-flex min-h-11 items-center text-primary hover:underline">
              Cek pesanan
            </Link>
          </nav>
        </div>

        <section aria-labelledby="footer-contact">
          <h2 id="footer-contact" className="mb-2 text-base">
            Contact person
          </h2>
          <p className="mb-2 text-sm text-muted-foreground">Ada pertanyaan atau mau order? Hubungi admin.</p>
          <FooterLink icon={HeadsetIcon} link={ADMIN_CONTACT} />
        </section>

        <section aria-labelledby="footer-community">
          <h2 id="footer-community" className="mb-2 text-base">
            Komunitas
          </h2>
          <ul className="flex flex-col">
            <li>
              <FooterLink icon={UsersRoundIcon} link={COMMUNITY_LINKS.discord} />
            </li>
            <li>
              <FooterLink icon={Music2Icon} link={COMMUNITY_LINKS.tiktok} />
            </li>
            <li>
              <FooterLink icon={MonitorPlayIcon} link={COMMUNITY_LINKS.youtube} />
            </li>
          </ul>
        </section>
      </div>

      <p className="border-t border-glass-border py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} RakoonApps · Jasa joki game · v{packageJson.version}
      </p>
    </footer>
  );
}

/** Link eksternal (tab baru) setinggi minimal 44px untuk target sentuh. */
function FooterLink({ icon: Icon, link }: { icon: LucideIcon; link: SiteLink }) {
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className="group -mx-2 flex min-h-11 items-center gap-3 rounded-control px-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-primary">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-sm font-medium group-hover:text-primary">{link.label}</span>
        <span className="truncate text-xs text-muted-foreground">{link.handle}</span>
      </span>
      <ExternalLinkIcon className="ml-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="sr-only">(buka di tab baru)</span>
    </a>
  );
}
