import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/session";
import { listGameOptions } from "@/server/services/game";
import { listOrderableProducts } from "@/server/services/order";
import { OrderForm } from "./order-form";
import type { ProductOption } from "../product-select";

export const metadata: Metadata = { title: "Input order" };

export default async function NewOrderPage() {
  await requireAdmin();
  const games = (await listGameOptions()).filter((game) => game.isActive === 1);
  const productLists = await Promise.all(games.map((game) => listOrderableProducts(game.gameId)));
  const productsByGame: Record<number, ProductOption[]> = Object.fromEntries(
    games.map((game, index) => [game.gameId, productLists[index] ?? []]),
  );

  return (
    <>
      <Link href="/admin/orders" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Pesanan
      </Link>
      <PageHeader title="Input order" />
      {games.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">Belum ada game aktif.</Card>
      ) : (
        <OrderForm games={games} productsByGame={productsByGame} />
      )}
    </>
  );
}
