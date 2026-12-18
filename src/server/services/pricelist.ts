import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { buildCategoryTree, flattenTree } from "@/lib/category-tree";
import type { CatalogProduct } from "@/lib/catalog";
import { db } from "@/server/db";
import { tbCategory, tbGame, tbPackageItem, tbProduct, viewActivePricelist } from "@/server/db/schema";

/** Game aktif yang punya minimal satu produk di pricelist. */
export async function listPublicGames() {
  return db
    .selectDistinct({ gameId: tbGame.gameId, gameCode: tbGame.gameCode, gameName: tbGame.gameName })
    .from(viewActivePricelist)
    .innerJoin(tbProduct, eq(tbProduct.productId, viewActivePricelist.productId))
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .innerJoin(tbGame, eq(tbGame.gameId, tbCategory.gameId))
    .orderBy(asc(tbGame.gameName));
}
export type PublicGame = Awaited<ReturnType<typeof listPublicGames>>[number];

/**
 * Katalog produk aktif satu game: hanya kolom dari view_active_pricelist + isi paket.
 * Urut mengikuti pohon kategori (sort_order), lalu urutan produk (tb_product.sort_order), lalu nama.
 * Dipakai pricelist publik dan pemilih produk di input order admin.
 */
export async function getCatalog(gameId: number): Promise<CatalogProduct[]> {
  const [rows, categories] = await Promise.all([
    db
      .select({
        productId: viewActivePricelist.productId,
        productName: viewActivePricelist.productName,
        category: viewActivePricelist.category,
        serviceType: viewActivePricelist.serviceType,
        unit: viewActivePricelist.unit,
        price: viewActivePricelist.price,
        isManualPrice: viewActivePricelist.isManualPrice,
        minQty: viewActivePricelist.minQty,
        patch: viewActivePricelist.patch,
        description: viewActivePricelist.description,
        imageUrl: viewActivePricelist.imageUrl,
        progressTracking: tbProduct.progressTracking,
        categoryId: tbProduct.categoryId,
        sortOrder: tbProduct.sortOrder,
      })
      .from(viewActivePricelist)
      .innerJoin(tbProduct, eq(tbProduct.productId, viewActivePricelist.productId))
      .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
      .where(eq(tbCategory.gameId, gameId)),
    db
      .select({
        categoryId: tbCategory.categoryId,
        parentId: tbCategory.parentId,
        categoryName: tbCategory.categoryName,
        sortOrder: tbCategory.sortOrder,
        isActive: tbCategory.isActive,
      })
      .from(tbCategory)
      .where(eq(tbCategory.gameId, gameId)),
  ]);

  const order = new Map(flattenTree(buildCategoryTree(categories)).map((node, index) => [node.categoryId, index]));

  const packageIds = rows.filter((row) => row.serviceType === "package").map((row) => row.productId);
  const contents = packageIds.length
    ? await db
        .select({
          packageId: tbPackageItem.packageId,
          productName: tbProduct.productName,
          qty: tbPackageItem.qty,
          unit: tbProduct.unit,
        })
        .from(tbPackageItem)
        .innerJoin(tbProduct, eq(tbProduct.productId, tbPackageItem.itemProductId))
        .where(inArray(tbPackageItem.packageId, packageIds))
        .orderBy(asc(tbPackageItem.packageId), asc(tbPackageItem.sortOrder), asc(tbProduct.productName))
    : [];

  return rows
    .sort(
      (a, b) =>
        (order.get(a.categoryId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.categoryId) ?? Number.MAX_SAFE_INTEGER) ||
        a.sortOrder - b.sortOrder ||
        a.productName.localeCompare(b.productName, "id"),
    )
    .map((row) => {
      const category = row.category ?? "";
      return {
        productId: row.productId,
        productName: row.productName,
        serviceType: row.serviceType,
        progressTracking: row.progressTracking,
        unit: row.unit,
        price: row.price,
        minQty: row.minQty,
        patch: row.patch,
        description: row.description?.trim() || null,
        imageUrl: row.imageUrl,
        category,
        topCategory: category.split(" > ")[0] ?? category,
        isManualPrice: row.isManualPrice === 1,
        packageItems: contents
          .filter((item) => item.packageId === row.productId)
          .map(({ productName, qty, unit }) => ({ productName, qty, unit })),
      };
    });
}
