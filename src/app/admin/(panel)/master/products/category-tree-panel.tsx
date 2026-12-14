"use client";

import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, PowerIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { buildCategoryTree, flattenTree, getDescendantIds, type CategoryNode } from "@/lib/category-tree";
import { deleteCategoryAction, moveCategoryAction, setCategoryActiveAction } from "./actions";
import { CategoryFormDialog } from "./category-form-dialog";

export type CategoryItem = {
  categoryId: number;
  parentId: number | null;
  categoryName: string;
  sortOrder: number;
  isActive: number;
  productCount: number;
};

type Props = {
  gameId: number;
  categories: CategoryItem[];
  selectedCategoryId: number | null;
};

export function CategoryTreePanel({ gameId, categories, selectedCategoryId }: Props) {
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const flat = useMemo(() => flattenTree(tree), [tree]);
  const hrefFor = (categoryId: number | null) =>
    `/admin/master/products?game=${gameId}${categoryId ? `&category=${categoryId}` : ""}`;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Kategori</CardTitle>
        <CategoryFormDialog
          gameId={gameId}
          options={flat}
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
              flat={flat}
              categories={categories}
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
  selectedCategoryId,
  hrefFor,
}: {
  node: CategoryNode<CategoryItem>;
  index: number;
  siblingsCount: number;
  gameId: number;
  flat: CategoryNode<CategoryItem>[];
  categories: CategoryItem[];
  selectedCategoryId: number | null;
  hrefFor: (categoryId: number | null) => string;
}) {
  const [pending, startTransition] = useTransition();
  const selected = selectedCategoryId === node.categoryId;
  const deletable = node.children.length === 0 && node.productCount === 0;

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
          {deletable ? (
            <ConfirmDialog
              destructive
              title={`Hapus ${node.categoryName}?`}
              description="Kategori kosong ini akan dihapus permanen."
              confirmLabel="Hapus"
              onConfirm={() => deleteCategoryAction(node.categoryId)}
              trigger={
                <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Hapus ${node.categoryName}`}>
                  <Trash2Icon />
                </Button>
              }
            />
          ) : null}
        </div>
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
              selectedCategoryId={selectedCategoryId}
              hrefFor={hrefFor}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
