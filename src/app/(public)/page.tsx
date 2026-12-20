import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { getCatalog, listPublicGames } from "@/server/services/pricelist";
import { listPublishedTestimonials } from "@/server/services/testimonial";
import { Pricelist } from "./pricelist";
import { TestimonialSection } from "./testimonial-section";

export const metadata: Metadata = { title: "Pricelist" };

export default async function PricelistPage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  const games = await listPublicGames();
  const requested = (await searchParams).game?.toUpperCase();
  const game = games.find((g) => g.gameCode === requested) ?? games[0];
  const [products, testimonials] = await Promise.all([game ? getCatalog(game.gameId) : [], listPublishedTestimonials()]);

  return (
    <>
      <h1 className="sr-only">Pricelist joki{game ? ` ${game.gameName}` : ""}</h1>
      <Image
        src="/brand/rakoonapps-banner.png"
        alt="RakoonApps. Proses rapi penuh perhatian, hasil memuaskan tanpa keraguan. Honkai: Star Rail"
        width={1960}
        height={256}
        sizes="(min-width: 1200px) 1200px, 100vw"
        preload
        className="mb-6 h-auto w-full rounded-card"
      />

      {games.length > 1 ? (
        <nav aria-label="Pilih game" className="mb-4 flex flex-wrap gap-2">
          {games.map((g) => (
            <Link
              key={g.gameCode}
              href={`/?game=${g.gameCode}`}
              aria-current={g.gameCode === game?.gameCode ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-pill border px-4 text-sm font-medium",
                g.gameCode === game?.gameCode
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border bg-surface hover:bg-muted",
              )}
            >
              {g.gameName}
            </Link>
          ))}
        </nav>
      ) : null}

      {game ? (
        <Pricelist
          key={game.gameCode}
          gameId={game.gameId}
          gameName={game.gameName}
          products={products}
          testimonials={<TestimonialSection testimonials={testimonials} />}
        />
      ) : (
        <p className="py-16 text-center text-muted-foreground">Pricelist belum tersedia.</p>
      )}
    </>
  );
}
