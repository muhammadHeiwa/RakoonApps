"use client";

import { ImageOffIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Gambar produk dari URL https bebas (diisi admin di form produk).
 * Memakai <img> biasa, bukan next/image, karena host gambar tidak bisa didaftarkan satu per satu.
 * Gambar gagal dimuat → kotak netral dengan ikon, supaya tata letak kartu tidak rusak.
 */
export function ProductImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)} role="img" aria-label={alt}>
        <ImageOffIcon className="size-5" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL eksternal bebas dari admin
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn("bg-muted object-cover", className)}
    />
  );
}
