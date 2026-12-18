import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buildCategoryTree, flattenTree } from "@/lib/category-tree";
import { requireAdmin } from "@/server/auth/session";
import { listCategories } from "@/server/services/category";
import { getGame } from "@/server/services/game";
import { listPatchOptions } from "@/server/services/product";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Tambah produk" };

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string; category?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const game = await getGame(Number(params.game) || 0);
  if (!game) redirect("/admin/master/products");

  const [categories, patches] = await Promise.all([listCategories(game.gameId), listPatchOptions(game.gameId)]);
  const options = flattenTree(buildCategoryTree(categories.filter((c) => !c.archivedAt)));
  const defaultCategory = options.find((c) => c.categoryId === Number(params.category));
  const activePatch = patches.find((p) => p.isActive === 1);

  return (
    <>
      <Link
        href={`/admin/master/products?game=${game.gameId}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Produk & kategori
      </Link>
      <PageHeader title="Tambah produk" description={game.gameName} />
      {options.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">Buat kategori dulu sebelum menambah produk.</Card>
      ) : (
        <Card className="max-w-3xl">
          <CardContent className="pt-5">
            <ProductForm
              gameId={game.gameId}
              categories={options}
              patches={patches}
              defaultValues={{
                categoryId: defaultCategory ? String(defaultCategory.categoryId) : "",
                patchId: "",
                productName: "",
                serviceType: "one_time",
                progressTracking: "none",
                isManualPrice: false,
                price: "",
                minQty: "1",
                estimatedHours: "",
                description: "",
                imageUrl: "",
                isActive: true,
              }}
            />
            {activePatch ? (
              <p className="mt-4 text-[13px] text-muted-foreground">
                Patch aktif saat ini: {activePatch.version}. Pilih patch hanya untuk produk yang berganti tiap patch
                (endgame, event).
              </p>
            ) : null}
          </CardContent>
        </Card>
      )}
    </>
  );
}
