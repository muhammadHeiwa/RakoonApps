import "server-only";
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { formatDateTimeData } from "@/lib/format";
import { categorySchema, type CategoryInput } from "@/lib/validation/master";
import { db, type Tx } from "@/server/db";
import { tbCategory, tbOrderDetail, tbPackageItem, tbProduct } from "@/server/db/schema";
import { buildCategoryTree, type CategoryRow, getDescendantIds, wouldCreateCycle } from "@/lib/category-tree";
import { ServiceError, toServiceError } from "./errors";

export type CategoryListRow = CategoryRow & {
  gameId: number;
  archivedAt: string | null;
  productCount: number;
  /** Produk langsung di kategori ini yang sudah pernah dipesan. */
  orderedProductCount: number;
};

/** Semua kategori satu game (datar, termasuk yang diarsip), dengan jumlah produk langsung. */
export async function listCategories(gameId: number): Promise<CategoryListRow[]> {
  return db
    .select({
      categoryId: tbCategory.categoryId,
      gameId: tbCategory.gameId,
      parentId: tbCategory.parentId,
      categoryName: tbCategory.categoryName,
      sortOrder: tbCategory.sortOrder,
      isActive: tbCategory.isActive,
      archivedAt: tbCategory.archivedAt,
      orderedProductCount: sql<number>`(SELECT COUNT(*) FROM tb_product WHERE tb_product.category_id = tb_category.category_id AND EXISTS (SELECT 1 FROM tb_order_detail WHERE tb_order_detail.product_id = tb_product.product_id))`.mapWith(
        Number,
      ),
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
    .select({ gameId: tbCategory.gameId, archivedAt: tbCategory.archivedAt })
    .from(tbCategory)
    .where(eq(tbCategory.categoryId, parentId))
    .limit(1);
  if (!parent) throw new ServiceError("Kategori induk tidak ditemukan.");
  if (parent.gameId !== gameId) throw new ServiceError("Kategori induk harus dari game yang sama.");
  if (parent.archivedAt) throw new ServiceError("Kategori induk sudah diarsip. Pulihkan dulu atau pilih induk lain.");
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
  await db.transaction(async (tx) => {
    const category = await getCategoryForUpdate(tx, categoryId);
    if (active && category.archivedAt) throw new ServiceError("Kategori ini diarsip. Pulihkan dulu sebelum diaktifkan.");
    await tx.update(tbCategory).set({ isActive: active ? 1 : 0 }).where(eq(tbCategory.categoryId, categoryId));
  });
}

// ------------------------------------------------------------------ hapus berantai & arsip

/** Kategori + semua sub-kategorinya (terdalam dulu, cocok untuk DELETE) dan produk di dalamnya, terkunci. */
async function loadSubtree(tx: Tx, category: { categoryId: number; gameId: number }) {
  const rows = await tx
    .select({
      categoryId: tbCategory.categoryId,
      parentId: tbCategory.parentId,
      categoryName: tbCategory.categoryName,
      sortOrder: tbCategory.sortOrder,
      isActive: tbCategory.isActive,
    })
    .from(tbCategory)
    .where(eq(tbCategory.gameId, category.gameId))
    .for("update");
  const parentOf = new Map(rows.map((row) => [row.categoryId, row.parentId]));
  const depth = (id: number) => {
    let value = 0;
    for (let parent = parentOf.get(id) ?? null; parent !== null && value < rows.length; parent = parentOf.get(parent) ?? null) {
      value += 1;
    }
    return value;
  };
  const categoryIds = [category.categoryId, ...getDescendantIds(rows, category.categoryId)].sort(
    (a, b) => depth(b) - depth(a),
  );
  const products = await tx
    .select({ productId: tbProduct.productId, productName: tbProduct.productName })
    .from(tbProduct)
    .where(inArray(tbProduct.categoryId, categoryIds))
    .for("update");
  return { categoryIds, products, productIds: products.map((product) => product.productId) };
}

/** Nama untuk pesan error: "A, B, C, dan 2 lainnya". */
function nameList(names: string[], max = 3) {
  const unique = [...new Set(names)];
  const shown = unique.slice(0, max).join(", ");
  return unique.length > max ? `${shown}, dan ${unique.length - max} lainnya` : shown;
}

/**
 * Hapus kategori NONAKTIF beserta semua sub-kategori, produk, dan isi paketnya dalam satu transaksi.
 * Ditolak bila ada produk di dalamnya yang pernah dipesan (arsipkan saja) atau menjadi isi paket di luar cabang ini.
 */
export async function deleteCategory(categoryId: number) {
  try {
    return await db.transaction(async (tx) => {
      const category = await getCategoryForUpdate(tx, categoryId);
      if (category.isActive) throw new ServiceError("Nonaktifkan kategori dulu sebelum dihapus.");
      const { categoryIds, products, productIds } = await loadSubtree(tx, category);

      if (productIds.length > 0) {
        const ordered = await tx
          .selectDistinct({ productId: tbOrderDetail.productId })
          .from(tbOrderDetail)
          .where(inArray(tbOrderDetail.productId, productIds));
        if (ordered.length > 0) {
          const orderedIds = new Set(ordered.map((row) => row.productId));
          const names = products.filter((p) => orderedIds.has(p.productId)).map((p) => p.productName);
          throw new ServiceError(
            `Tidak bisa dihapus: ${ordered.length} produk sudah pernah dipesan (${nameList(names)}). Arsipkan saja.`,
          );
        }
        const external = await tx
          .select({ packageName: tbProduct.productName })
          .from(tbPackageItem)
          .innerJoin(tbProduct, eq(tbProduct.productId, tbPackageItem.packageId))
          .where(and(inArray(tbPackageItem.itemProductId, productIds), notInArray(tbPackageItem.packageId, productIds)));
        if (external.length > 0) {
          throw new ServiceError(
            `Tidak bisa dihapus: ada produk di kategori ini yang menjadi isi paket lain (${nameList(external.map((e) => e.packageName))}). Keluarkan dari paket dulu.`,
          );
        }
        await tx.delete(tbPackageItem).where(inArray(tbPackageItem.packageId, productIds));
        await tx.delete(tbPackageItem).where(inArray(tbPackageItem.itemProductId, productIds));
        await tx.delete(tbProduct).where(inArray(tbProduct.productId, productIds));
      }
      // Terdalam dulu agar FK parent_id tidak menolak.
      for (const id of categoryIds) await tx.delete(tbCategory).where(eq(tbCategory.categoryId, id));
      return { categories: categoryIds.length, products: productIds.length };
    });
  } catch (err) {
    throw toServiceError(err, { referenced: "Kategori masih dipakai data lain. Arsipkan saja." });
  }
}

/**
 * Arsipkan kategori NONAKTIF: kategori, semua sub-kategori, dan produk di dalamnya dicap archived_at yang sama
 * (yang sudah diarsip lebih dulu tidak diubah). Data tetap ada untuk riwayat order dan laporan.
 */
export async function archiveCategory(categoryId: number) {
  return db.transaction(async (tx) => {
    const category = await getCategoryForUpdate(tx, categoryId);
    if (category.archivedAt) throw new ServiceError("Kategori ini sudah diarsip.");
    if (category.isActive) throw new ServiceError("Nonaktifkan kategori dulu sebelum diarsip.");
    const { categoryIds, productIds } = await loadSubtree(tx, category);
    const archivedAt = formatDateTimeData(new Date());
    await tx
      .update(tbCategory)
      .set({ archivedAt })
      .where(and(inArray(tbCategory.categoryId, categoryIds), isNull(tbCategory.archivedAt)));
    if (productIds.length > 0) {
      await tx
        .update(tbProduct)
        .set({ archivedAt })
        .where(and(inArray(tbProduct.productId, productIds), isNull(tbProduct.archivedAt)));
    }
    return { categories: categoryIds.length, products: productIds.length };
  });
}

/** Pulihkan kategori dari arsip beserta isi yang diarsip bersamanya. Tetap nonaktif; aktifkan manual bila perlu. */
export async function restoreCategory(categoryId: number) {
  await db.transaction(async (tx) => {
    const category = await getCategoryForUpdate(tx, categoryId);
    if (!category.archivedAt) throw new ServiceError("Kategori ini tidak diarsip.");
    if (category.parentId !== null) {
      const [parent] = await tx
        .select({ archivedAt: tbCategory.archivedAt })
        .from(tbCategory)
        .where(eq(tbCategory.categoryId, category.parentId))
        .limit(1);
      if (parent?.archivedAt) throw new ServiceError("Kategori induknya juga diarsip. Pulihkan induknya dulu.");
    }
    const { categoryIds, productIds } = await loadSubtree(tx, category);
    const batch = category.archivedAt;
    await tx
      .update(tbCategory)
      .set({ archivedAt: null })
      .where(and(inArray(tbCategory.categoryId, categoryIds), eq(tbCategory.archivedAt, batch)));
    if (productIds.length > 0) {
      await tx
        .update(tbProduct)
        .set({ archivedAt: null })
        .where(and(inArray(tbProduct.productId, productIds), eq(tbProduct.archivedAt, batch)));
    }
  });
}
