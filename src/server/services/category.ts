import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { categorySchema, type CategoryInput } from "@/lib/validation/master";
import { db, type Tx } from "@/server/db";
import { tbCategory, tbProduct } from "@/server/db/schema";
import { buildCategoryTree, type CategoryRow, wouldCreateCycle } from "@/lib/category-tree";
import { ServiceError, toServiceError } from "./errors";

export type CategoryListRow = CategoryRow & { gameId: number; productCount: number };

/** Semua kategori satu game (datar), dengan jumlah produk langsung. */
export async function listCategories(gameId: number): Promise<CategoryListRow[]> {
  return db
    .select({
      categoryId: tbCategory.categoryId,
      gameId: tbCategory.gameId,
      parentId: tbCategory.parentId,
      categoryName: tbCategory.categoryName,
      sortOrder: tbCategory.sortOrder,
      isActive: tbCategory.isActive,
      productCount: sql<number>`(SELECT COUNT(*) FROM tb_product WHERE tb_product.category_id = ${tbCategory.categoryId})`.mapWith(
        Number,
      ),
    })
    .from(tbCategory)
    .where(eq(tbCategory.gameId, gameId))
    .orderBy(asc(tbCategory.sortOrder), asc(tbCategory.categoryName));
}

export async function getCategoryTree(gameId: number) {
  return buildCategoryTree(await listCategories(gameId));
}

async function getCategoryForUpdate(tx: Tx, categoryId: number) {
  const [category] = await tx.select().from(tbCategory).where(eq(tbCategory.categoryId, categoryId)).for("update");
  if (!category) throw new ServiceError("Kategori tidak ditemukan.");
  return category;
}

async function assertParentInGame(tx: Tx, parentId: number | null, gameId: number) {
  if (parentId === null) return;
  const [parent] = await tx
    .select({ gameId: tbCategory.gameId })
    .from(tbCategory)
    .where(eq(tbCategory.categoryId, parentId))
    .limit(1);
  if (!parent) throw new ServiceError("Kategori induk tidak ditemukan.");
  if (parent.gameId !== gameId) throw new ServiceError("Kategori induk harus dari game yang sama.");
}

const siblingsOf = (gameId: number, parentId: number | null) =>
  and(eq(tbCategory.gameId, gameId), parentId === null ? isNull(tbCategory.parentId) : eq(tbCategory.parentId, parentId));

async function nextSortOrder(tx: Tx, gameId: number, parentId: number | null) {
  const [row] = await tx
    .select({ max: sql<number | null>`MAX(tb_category.sort_order)` })
    .from(tbCategory)
    .where(siblingsOf(gameId, parentId));
  return Number(row?.max ?? 0) + 1;
}

export async function createCategory(gameId: number, input: CategoryInput) {
  const data = categorySchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      await assertParentInGame(tx, data.parentId, gameId);
      const sortOrder = await nextSortOrder(tx, gameId, data.parentId);
      const [result] = await tx.insert(tbCategory).values({ gameId, ...data, sortOrder });
      return result.insertId;
    });
  } catch (err) {
    throw toServiceError(err);
  }
}

/** Ubah nama dan/atau pindahkan kategori ke induk lain (dalam game yang sama, tanpa siklus). */
export async function updateCategory(categoryId: number, input: CategoryInput) {
  const data = categorySchema.parse(input);
  await db.transaction(async (tx) => {
    const category = await getCategoryForUpdate(tx, categoryId);
    await assertParentInGame(tx, data.parentId, category.gameId);
    const rows = await tx
      .select({
        categoryId: tbCategory.categoryId,
        parentId: tbCategory.parentId,
        categoryName: tbCategory.categoryName,
        sortOrder: tbCategory.sortOrder,
        isActive: tbCategory.isActive,
      })
      .from(tbCategory)
      .where(eq(tbCategory.gameId, category.gameId));
    if (wouldCreateCycle(rows, categoryId, data.parentId)) {
      throw new ServiceError("Kategori tidak bisa dipindah ke dirinya sendiri atau ke sub-kategorinya.");
    }
    const moved = category.parentId !== data.parentId;
    await tx
      .update(tbCategory)
      .set({
        categoryName: data.categoryName,
        parentId: data.parentId,
        ...(moved ? { sortOrder: await nextSortOrder(tx, category.gameId, data.parentId) } : {}),
      })
      .where(eq(tbCategory.categoryId, categoryId));
  });
}

/** Geser urutan kategori di antara saudaranya (urutan dinormalkan 1..n). */
export async function moveCategory(categoryId: number, direction: "up" | "down") {
  await db.transaction(async (tx) => {
    const category = await getCategoryForUpdate(tx, categoryId);
    const siblings = await tx
      .select({ categoryId: tbCategory.categoryId })
      .from(tbCategory)
      .where(siblingsOf(category.gameId, category.parentId))
      .orderBy(asc(tbCategory.sortOrder), asc(tbCategory.categoryName))
      .for("update");
    const ids = siblings.map((s) => s.categoryId);
    const index = ids.indexOf(categoryId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    for (const [i, id] of ids.entries()) {
      await tx.update(tbCategory).set({ sortOrder: i + 1 }).where(eq(tbCategory.categoryId, id));
    }
  });
}

export async function setCategoryActive(categoryId: number, active: boolean) {
  const [result] = await db
    .update(tbCategory)
    .set({ isActive: active ? 1 : 0 })
    .where(eq(tbCategory.categoryId, categoryId));
  if (result.affectedRows === 0) throw new ServiceError("Kategori tidak ditemukan.");
}

/** Hapus hanya kategori kosong (tanpa sub-kategori dan tanpa produk). */
export async function deleteCategory(categoryId: number) {
  const [child] = await db
    .select({ id: tbCategory.categoryId })
    .from(tbCategory)
    .where(eq(tbCategory.parentId, categoryId))
    .limit(1);
  if (child) throw new ServiceError("Kategori masih punya sub-kategori. Nonaktifkan saja.");
  const [product] = await db
    .select({ id: tbProduct.productId })
    .from(tbProduct)
    .where(eq(tbProduct.categoryId, categoryId))
    .limit(1);
  if (product) throw new ServiceError("Kategori masih punya produk. Nonaktifkan saja.");
  try {
    const [result] = await db.delete(tbCategory).where(eq(tbCategory.categoryId, categoryId));
    if (result.affectedRows === 0) throw new ServiceError("Kategori tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, { referenced: "Kategori masih dipakai. Nonaktifkan saja." });
  }
}
