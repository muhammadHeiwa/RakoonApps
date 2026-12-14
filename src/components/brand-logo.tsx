import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logo RakoonApps dari file pemilik (public/brand/rakoonapps-logo.png).
 * Sementara memakai logo penuh; ganti `src` bila ikon persegi sudah tersedia.
 */
export function BrandLogo({ size = 36, withText = true, className }: { size?: number; withText?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Image
        src="/brand/rakoonapps-logo.png"
        alt="RakoonApps"
        width={size}
        height={size}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
        priority
      />
      {withText ? (
        <span className="font-heading text-lg font-extrabold leading-none">
          <span className="text-primary">Rakoon</span>
          <span className="text-secondary">Apps</span>
        </span>
      ) : null}
    </span>
  );
}
