import { ArchiveIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buildCategoryTree, flattenTree, getDescendantIds } from "@/lib/category-tree";
import { requireAdmin } from "@/server/auth/session";
import { listCategories } from "@/server/services/category";
import { listGameOptions } from "@/server/services/game";
import { listPatchOptions, listProducts } from "@/server/services/product";
import { CategoryTreePanel } from "./category-tree-panel";
import { GameSwitcher } from "./game-switcher";
import { ProductOrderDialog } from "./product-order-dialog";
import { ProductTable, type ProductRow } from "./product-table";

export const metadata: Metadata = { title: "Produk & kategori" };

type SearchParams = Promise<{ game?: string; category?: string; arsip?: string }>;

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const games = await listGameOptions();

  if (games.length === 0) {
    return (
      <>
        <PageHeader title="Produk & kategori" />
        <Card className="p-8 text-center text-muted-foreground">
          Belum ada game.{" "}
          <Link href="/admin/master/games" className="text-primary hover:underline">
            Tambah game dulu
          </Link>
          .
        </Card>
      </>
    );
  }

  const requestedGame = Number(params.game);
  const game = games.find((g) => g.gameId === requestedGame) ?? games.find((g) => g.isActive === 1) ?? games[0]!;

  const showArchived = params.arsip === "1";
  const [allCategories, allProducts, patches] = await Promise.all([
    listCategories(game.gameId),
    listProducts(game.gameId),
    listPatchOptions(game.gameId),
  ]);
  // Arsip disembunyikan kecuali "Tampilkan arsip" dipilih.
  const categories = showArchived ? allCategories : allCategories.filter((c) => !c.archivedAt);
  const products = showArchived ? allProducts : allProducts.filter((p) => !p.archivedAt);

  const requestedCategory = Number(params.category);
  const selectedCategory = categories.find((c) => c.categoryId === requestedCategory) ?? null;
  const visibleCategoryIds = selectedCategory
    ? new Set([selectedCategory.categoryId, ...getDescendantIds(categories, selectedCategory.categoryId)])
    : null;

  const pathById = new Map(flattenTree(buildCategoryTree(categories)).map((node) => [node.categoryId, node.path]));
  const rows: ProductRow[] = products
    .filter((p) => !visibleCategoryIds || visibleCategoryIds.has(p.categoryId))
    .map((p) => ({ ...p, categoryPath: pathById.get(p.categoryId) ?? "-" }));

  // Produk yang berada langsung di kategori terpilih, sesuai urutan tampil (untuk dialog urutan).
  const orderable = selectedCategory
    ? products
        .filter((p) => p.categoryId === selectedCategory.categoryId && !p.archivedAt)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.productName.localeCompare(b.productName, "id"))
        .map(({ productId, productName, isActive }) => ({ productId, productName, isActive }))
    : [];

  const newHref = `/admin/master/products/new?game=${game.gameId}${selectedCategory && !selectedCategory.archivedAt ? `&category=${selectedCategory.categoryId}` : ""}`;
  const archiveToggleHref = `/admin/master/products?game=${game.gameId}${selectedCategory ? `&category=${selectedCategory.categoryId}` : ""}${showArchived ? "" : "&arsip=1"}`;

  return (
    <>
      <PageHeader
        title="Produk & kategori"
        description={
          selectedCategory
            ? `Kategori: ${pathById.get(selectedCategory.categoryId)}`
            : "Semua kategori. Pilih kategori untuk mengatur urutan produknya di pricelist."
        }
        actions={
          <>
            <GameSwitcher games={games} gameId={game.gameId} />
            <Button asChild variant="outline">
              <Link href={archiveToggleHref}>
                <ArchiveIcon /> {showArchived ? "Sembunyikan arsip" : "Tampilkan arsip"}
              </Link>
            </Button>
            {selectedCategory ? (
              <ProductOrderDialog
                key={orderable.map((p) => p.productId).join(",")}
                categoryId={selectedCategory.categoryId}
                categoryName={pathById.get(selectedCategory.categoryId) ?? selectedCategory.categoryName}
                products={orderable}
              />
            ) : null}
            <Button asChild>
              <Link href={newHref}>
                <PlusIcon /> Tambah produk
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div>
          <CategoryTreePanel
            gameId={game.gameId}
            categories={categories}
            allCategories={allCategories}
            showArchived={showArchived}
            selectedCategoryId={selectedCategory?.categoryId ?? null}
          />
        </div>
        <Card className="min-w-0">
          <ProductTable
            key={showArchived ? "arsip" : "biasa"}
            products={rows}
            patchVersions={patches.map((p) => p.version)}
            showArchived={showArchived}
          />
        </Card>
      </div>
    </>
  );
}
