import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { productSchema, type ProductData, type ProductInput } from "@/lib/validation/master";
import { db, type Tx } from "@/server/db";
import { tbCategory, tbPackageItem, tbPatch, tbProduct } from "@/server/db/schema";
import { ServiceError, toServiceError } from "./errors";

/** Produk satu game, beserta kategori, patch, dan jumlah pemakaian. */
export async function listProducts(gameId: number) {
  return db
    .select({
      productId: tbProduct.productId,
      categoryId: tbProduct.categoryId,
      patchId: tbProduct.patchId,
      patchVersion: tbPatch.version,
      patchActive: tbPatch.isActive,
      productName: tbProduct.productName,
      serviceType: tbProduct.serviceType,
      unit: tbProduct.unit,
      price: tbProduct.price,
      isManualPrice: tbProduct.isManualPrice,
      minQty: tbProduct.minQty,
      estimatedHours: tbProduct.estimatedHours,
      isActive: tbProduct.isActive,
      updatedAt: tbProduct.updatedAt,
      packageItemCount: sql<number>`(SELECT COUNT(*) FROM tb_package_item WHERE tb_package_item.package_id = ${tbProduct.productId})`.mapWith(
        Number,
      ),
      usedInPackageCount: sql<number>`(SELECT COUNT(*) FROM tb_package_item WHERE tb_package_item.item_product_id = ${tbProduct.productId})`.mapWith(
        Number,
      ),
      orderCount: sql<number>`(SELECT COUNT(*) FROM tb_order_detail WHERE tb_order_detail.product_id = ${tbProduct.productId})`.mapWith(
        Number,
      ),
    })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .leftJoin(tbPatch, eq(tbPatch.patchId, tbProduct.patchId))
    .where(eq(tbCategory.gameId, gameId))
    .orderBy(desc(tbProduct.isActive), asc(tbCategory.sortOrder), asc(tbProduct.productName));
}

export type ProductListRow = Awaited<ReturnType<typeof listProducts>>[number];

export async function getProduct(productId: number) {
  const [row] = await db
    .select({ product: tbProduct, gameId: tbCategory.gameId })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .where(eq(tbProduct.productId, productId))
    .limit(1);
  return row ? { ...row.product, gameId: row.gameId } : null;
}

/** Validasi relasi: kategori ada, patch (bila diisi) dari game yang sama. Mengembalikan gameId. */
async function assertRelations(tx: Tx, data: ProductData): Promise<number> {
  const [category] = await tx
    .select({ gameId: tbCategory.gameId })
    .from(tbCategory)
    .where(eq(tbCategory.categoryId, data.categoryId))
    .limit(1);
  if (!category) throw new ServiceError("Kategori tidak ditemukan.");
  if (data.patchId !== null) {
    const [patch] = await tx
      .select({ gameId: tbPatch.gameId })
      .from(tbPatch)
      .where(eq(tbPatch.patchId, data.patchId))
      .limit(1);
    if (!patch) throw new ServiceError("Patch tidak ditemukan.");
    if (patch.gameId !== category.gameId) throw new ServiceError("Patch harus dari game yang sama dengan kategori.");
  }
  return category.gameId;
}

export async function createProduct(input: ProductInput) {
  const data = productSchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      await assertRelations(tx, data);
      const [result] = await tx.insert(tbProduct).values(data);
      return result.insertId;
    });
  } catch (err) {
    throw toServiceError(err);
  }
}

export async function updateProduct(productId: number, input: ProductInput) {
  const data = productSchema.parse(input);
  try {
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ serviceType: tbProduct.serviceType, gameId: tbCategory.gameId })
        .from(tbProduct)
        .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
        .where(eq(tbProduct.productId, productId))
        .for("update");
      if (!current) throw new ServiceError("Produk tidak ditemukan.");

      const gameId = await assertRelations(tx, data);
      if (gameId !== current.gameId) throw new ServiceError("Produk tidak bisa dipindah ke game lain.");

      if (current.serviceType === "package" && data.serviceType !== "package") {
        const [item] = await tx
          .select({ id: tbPackageItem.itemProductId })
          .from(tbPackageItem)
          .where(eq(tbPackageItem.packageId, productId))
          .limit(1);
        if (item) throw new ServiceError("Kosongkan isi paket dulu sebelum mengubah tipe layanan.");
      }
      if (current.serviceType !== "package" && data.serviceType === "package") {
        const [usage] = await tx
          .select({ id: tbPackageItem.packageId })
          .from(tbPackageItem)
          .where(eq(tbPackageItem.itemProductId, productId))
          .limit(1);
        if (usage) throw new ServiceError("Produk ini menjadi isi paket lain, jadi tidak bisa dijadikan paket.");
      }

      await tx.update(tbProduct).set(data).where(eq(tbProduct.productId, productId));
    });
  } catch (err) {
    throw toServiceError(err);
  }
}

export async function setProductActive(productId: number, active: boolean) {
  const [result] = await db
    .update(tbProduct)
    .set({ isActive: active ? 1 : 0 })
    .where(eq(tbProduct.productId, productId));
  if (result.affectedRows === 0) throw new ServiceError("Produk tidak ditemukan.");
}

/** Hapus hanya jika belum pernah dipesan dan bukan isi paket lain (isi paketnya sendiri ikut terhapus). */
export async function deleteProduct(productId: number) {
  try {
    const [result] = await db.delete(tbProduct).where(eq(tbProduct.productId, productId));
    if (result.affectedRows === 0) throw new ServiceError("Produk tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, {
      referenced: "Produk sudah pernah dipesan atau menjadi isi paket. Nonaktifkan saja.",
    });
  }
}

/** Patch milik game produk (untuk pilihan di form). */
export async function listPatchOptions(gameId: number) {
  return db
    .select({ patchId: tbPatch.patchId, version: tbPatch.version, isActive: tbPatch.isActive })
    .from(tbPatch)
    .where(eq(tbPatch.gameId, gameId))
    .orderBy(desc(tbPatch.startDate));
}
