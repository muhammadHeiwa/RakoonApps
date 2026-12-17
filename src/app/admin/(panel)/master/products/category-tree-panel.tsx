"use client";

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { buildCategoryTree, flattenTree, getDescendantIds, type CategoryNode } from "@/lib/category-tree";
import {
  archiveCategoryAction,
  deleteCategoryAction,
  moveCategoryAction,
  restoreCategoryAction,
  setCategoryActiveAction,
} from "./actions";
import { CategoryFormDialog } from "./category-form-dialog";

export type CategoryItem = {
  categoryId: number;
  parentId: number | null;
  categoryName: string;
  sortOrder: number;
  isActive: number;
  archivedAt: string | null;
  productCount: number;
  orderedProductCount: number;
};

/** Isi satu cabang (kategori + semua keturunannya, termasuk yang diarsip). */
type SubtreeStats = { subCategories: number; products: number; orderedProducts: number };

type Props = {
  gameId: number;
  /** Kategori yang ditampilkan (tanpa arsip kecuali showArchived). */
  categories: CategoryItem[];
  /** Semua kategori game, termasuk arsip: dasar hitungan isi cabang. */
  allCategories: CategoryItem[];
  showArchived: boolean;
  selectedCategoryId: number | null;
};

export function CategoryTreePanel({ gameId, categories, allCategories, showArchived, selectedCategoryId }: Props) {
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const flat = useMemo(() => flattenTree(tree), [tree]);
  // Pilihan induk di form kategori: tanpa kategori yang diarsip.
  const parentOptions = useMemo(() => flat.filter((node) => !node.archivedAt), [flat]);
  const stats = useMemo(() => {
    const byId = new Map(allCategories.map((c) => [c.categoryId, c]));
    return new Map(
      allCategories.map((c) => {
        const rows = [c.categoryId, ...getDescendantIds(allCategories, c.categoryId)].map((id) => byId.get(id)!);
        const value: SubtreeStats = {
          subCategories: rows.length - 1,
          products: rows.reduce((sum, row) => sum + row.productCount, 0),
          orderedProducts: rows.reduce((sum, row) => sum + row.orderedProductCount, 0),
        };
        return [c.categoryId, value];
      }),
    );
  }, [allCategories]);
  const hrefFor = (categoryId: number | null) =>
    `/admin/master/products?game=${gameId}${categoryId ? `&category=${categoryId}` : ""}${showArchived ? "&arsip=1" : ""}`;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Kategori</CardTitle>
        <CategoryFormDialog
          gameId={gameId}
          options={parentOptions}
          trigger={
            <Button size="sm" variant="outline-primary">
              <PlusIcon /> Kategori
            </Button>
          }
        />
      </CardHeader>
      <CardContent className="px-2">
        <Link
          href={hrefFor(null)}
          className={cn(
            "block rounded-control px-3 py-2 text-sm font-medium",
            selectedCategoryId === null ? "bg-primary-soft text-primary" : "hover:bg-muted",
          )}
        >
          Semua kategori
        </Link>
        {tree.length === 0 ? <p className="px-3 py-4 text-sm text-muted-foreground">Belum ada kategori.</p> : null}
        <ul className="mt-1">
          {tree.map((node, index) => (
            <TreeNode
              key={node.categoryId}
              node={node}
              siblingsCount={tree.length}
              index={index}
              gameId={gameId}
              flat={parentOptions}
              categories={categories}
              stats={stats}
              selectedCategoryId={selectedCategoryId}
              hrefFor={hrefFor}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function TreeNode({
  node,
  index,
  siblingsCount,
  gameId,
  flat,
  categories,
  stats,
  selectedCategoryId,
  hrefFor,
}: {
  node: CategoryNode<CategoryItem>;
  index: number;
  siblingsCount: number;
  gameId: number;
  flat: CategoryNode<CategoryItem>[];
  categories: CategoryItem[];
  stats: Map<number, SubtreeStats>;
  selectedCategoryId: number | null;
  hrefFor: (categoryId: number | null) => string;
}) {
  const [pending, startTransition] = useTransition();
  const selected = selectedCategoryId === node.categoryId;
  const archived = node.archivedAt !== null;
  const stat = stats.get(node.categoryId) ?? { subCategories: 0, products: 0, orderedProducts: 0 };
  const contents = [
    stat.subCategories > 0 ? `${stat.subCategories} sub-kategori` : null,
    stat.products > 0 ? `${stat.products} produk` : null,
  ].filter(Boolean);
  const contentText = contents.length > 0 ? `beserta ${contents.join(" dan ")} di dalamnya` : "(kosong)";

  const move = (direction: "up" | "down") =>
    startTransition(async () => {
      const result = await moveCategoryAction(node.categoryId, direction);
      if (!result.ok) toast.error(result.error);
    });

  return (
    <li>
      <div
        className={cn(
          "group flex items-center gap-1 rounded-control pr-1",
          selected ? "bg-primary-soft" : "hover:bg-muted",
          pending && "opacity-60",
        )}
        style={{ paddingLeft: `${node.depth * 16}px` }}
      >
        <Link
          href={hrefFor(node.categoryId)}
          className={cn(
            "min-w-0 flex-1 truncate px-3 py-2 text-sm",
            selected ? "font-semibold text-primary" : "text-foreground",
            !node.effectiveActive && "text-muted-foreground line-through",
          )}
          title={node.path}
        >
          {node.categoryName}
          <span className="ml-1.5 text-xs text-muted-foreground no-underline">{node.productCount}</span>
        </Link>
        {archived ? (
          <div className="flex shrink-0 items-center gap-1">
            <Badge variant="neutral">Arsip</Badge>
            <ConfirmDialog
              title={`Pulihkan ${node.categoryName}?`}
              description="Kategori ini dan isi yang diarsip bersamanya tampil lagi di Master data. Statusnya tetap nonaktif; aktifkan manual bila perlu."
              confirmLabel="Pulihkan"
              onConfirm={() => restoreCategoryAction(node.categoryId)}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label={`Pulihkan ${node.categoryName}`}>
                  <ArchiveRestoreIcon />
                </Button>
              }
            />
          </div>
        ) : (
          <div className="flex shrink-0 items-center opacity-100 transition-opacity focus-within:opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Naikkan ${node.categoryName}`}
              disabled={pending || index === 0}
              onClick={() => move("up")}
            >
              <ArrowUpIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Turunkan ${node.categoryName}`}
              disabled={pending || index === siblingsCount - 1}
              onClick={() => move("down")}
            >
              <ArrowDownIcon />
            </Button>
            <CategoryFormDialog
              gameId={gameId}
              options={flat}
              defaultParentId={node.categoryId}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label={`Tambah sub-kategori di ${node.categoryName}`}>
                  <PlusIcon />
                </Button>
              }
            />
            <CategoryFormDialog
              gameId={gameId}
              options={flat}
              category={node}
              excludeIds={new Set([node.categoryId, ...getDescendantIds(categories, node.categoryId)])}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${node.categoryName}`}>
                  <PencilIcon />
                </Button>
              }
            />
            <ConfirmDialog
              title={node.isActive ? `Nonaktifkan ${node.categoryName}?` : `Aktifkan ${node.categoryName}?`}
              description={
                node.isActive
                  ? "Kategori ini beserta sub-kategori dan produknya tidak tampil di pricelist."
                  : "Kategori ini tampil lagi di pricelist (jika induknya aktif)."
              }
              confirmLabel={node.isActive ? "Nonaktifkan" : "Aktifkan"}
              onConfirm={() => setCategoryActiveAction(node.categoryId, node.isActive !== 1)}
              trigger={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={node.isActive ? `Nonaktifkan ${node.categoryName}` : `Aktifkan ${node.categoryName}`}
                  className={node.isActive ? undefined : "text-muted-foreground"}
                >
                  <PowerIcon />
                </Button>
              }
            />
            {/* Kategori nonaktif: hapus bila belum ada transaksi di cabangnya, selain itu arsipkan. */}
            {node.isActive === 1 ? null : stat.orderedProducts === 0 ? (
              <ConfirmDialog
                destructive
                title={`Hapus ${node.categoryName}?`}
                description={`Kategori ini ${contentText} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
                confirmLabel="Hapus"
                onConfirm={() => deleteCategoryAction(node.categoryId)}
                trigger={
                  <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Hapus ${node.categoryName}`}>
                    <Trash2Icon />
                  </Button>
                }
              />
            ) : (
              <ConfirmDialog
                title={`Arsipkan ${node.categoryName}?`}
                description={`${stat.orderedProducts} produk di cabang ini sudah pernah dipesan, jadi tidak bisa dihapus. Kategori ini ${contentText} disembunyikan dari Master data; riwayat order dan laporan tetap utuh. Bisa dipulihkan lewat "Tampilkan arsip".`}
                confirmLabel="Arsipkan"
                onConfirm={() => archiveCategoryAction(node.categoryId)}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Arsipkan ${node.categoryName}`}>
                    <ArchiveIcon />
                  </Button>
                }
              />
            )}
          </div>
        )}
      </div>
      {node.children.length > 0 ? (
        <ul>
          {node.children.map((child, childIndex) => (
            <TreeNode
              key={child.categoryId}
              node={child}
              index={childIndex}
              siblingsCount={node.children.length}
              gameId={gameId}
              flat={flat}
              categories={categories}
              stats={stats}
              selectedCategoryId={selectedCategoryId}
              hrefFor={hrefFor}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
