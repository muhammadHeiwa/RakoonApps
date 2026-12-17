import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { formatDateTimeData } from "@/lib/format";
import {
  productSchema,
  reorderProductsSchema,
  type ProductData,
  type ProductInput,
  type ReorderProductsInput,
} from "@/lib/validation/master";
import { db, type Tx } from "@/server/db";
import { tbCategory, tbOrderDetail, tbPackageItem, tbPatch, tbProduct, tbProgressLog } from "@/server/db/schema";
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
      sortOrder: tbProduct.sortOrder,
      serviceType: tbProduct.serviceType,
      progressTracking: tbProduct.progressTracking,
      unit: tbProduct.unit,
      price: tbProduct.price,
      isManualPrice: tbProduct.isManualPrice,
      minQty: tbProduct.minQty,
      estimatedHours: tbProduct.estimatedHours,
      isActive: tbProduct.isActive,
      archivedAt: tbProduct.archivedAt,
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
    .orderBy(desc(tbProduct.isActive), asc(tbCategory.sortOrder), asc(tbProduct.sortOrder), asc(tbProduct.productName));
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

/** Posisi terakhir di sebuah kategori (produk baru / pindah kategori tampil paling bawah). */
async function nextSortOrder(tx: Tx, categoryId: number): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number>`COALESCE(MAX(${tbProduct.sortOrder}), 0)`.mapWith(Number) })
    .from(tbProduct)
    .where(eq(tbProduct.categoryId, categoryId));
  return (row?.max ?? 0) + 1;
}

/**
 * Validasi relasi: kategori ada dan tidak diarsip (kecuali kategori produk saat ini, `keepCategoryId`),
 * patch (bila diisi) dari game yang sama. Mengembalikan gameId.
 */
async function assertRelations(tx: Tx, data: ProductData, keepCategoryId: number | null = null): Promise<number> {
  const [category] = await tx
    .select({ gameId: tbCategory.gameId, archivedAt: tbCategory.archivedAt })
    .from(tbCategory)
    .where(eq(tbCategory.categoryId, data.categoryId))
    .limit(1);
  if (!category) throw new ServiceError("Kategori tidak ditemukan.");
  if (category.archivedAt && data.categoryId !== keepCategoryId) {
    throw new ServiceError("Kategori ini sudah diarsip. Pilih kategori lain.");
  }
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
      const sortOrder = await nextSortOrder(tx, data.categoryId);
      const [result] = await tx.insert(tbProduct).values({ ...data, sortOrder });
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
        .select({
          serviceType: tbProduct.serviceType,
          progressTracking: tbProduct.progressTracking,
          categoryId: tbProduct.categoryId,
          archivedAt: tbProduct.archivedAt,
          gameId: tbCategory.gameId,
        })
        .from(tbProduct)
        .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
        .where(eq(tbProduct.productId, productId))
        .for("update");
      if (!current) throw new ServiceError("Produk tidak ditemukan.");
      if (current.archivedAt && data.isActive === 1) {
        throw new ServiceError("Produk ini diarsip. Pulihkan dulu sebelum diaktifkan.");
      }

      const gameId = await assertRelations(tx, data, current.categoryId);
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
      // Log progres lama ditafsirkan menurut jenis pelacakan produk (per hari / per minggu).
      if (current.progressTracking !== data.progressTracking) {
        const [logged] = await tx
          .select({ id: tbProgressLog.progressId })
          .from(tbProgressLog)
          .innerJoin(tbOrderDetail, eq(tbOrderDetail.orderDetailId, tbProgressLog.orderDetailId))
          .where(eq(tbOrderDetail.productId, productId))
          .limit(1);
        if (logged) {
          throw new ServiceError("Pelacakan progres tidak bisa diubah karena produk ini sudah punya log progres di pesanan.");
        }
      }

      const moved = current.categoryId !== data.categoryId;
      await tx
        .update(tbProduct)
        .set(moved ? { ...data, sortOrder: await nextSortOrder(tx, data.categoryId) } : data)
        .where(eq(tbProduct.productId, productId));
    });
  } catch (err) {
    throw toServiceError(err);
  }
}

async function getProductForUpdate(tx: Tx, productId: number) {
  const [row] = await tx
    .select({
      isActive: tbProduct.isActive,
      archivedAt: tbProduct.archivedAt,
      categoryArchivedAt: tbCategory.archivedAt,
    })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .where(eq(tbProduct.productId, productId))
    .for("update");
  if (!row) throw new ServiceError("Produk tidak ditemukan.");
  return row;
}

export async function setProductActive(productId: number, active: boolean) {
  await db.transaction(async (tx) => {
    const product = await getProductForUpdate(tx, productId);
    if (active && product.archivedAt) throw new ServiceError("Produk ini diarsip. Pulihkan dulu sebelum diaktifkan.");
    await tx.update(tbProduct).set({ isActive: active ? 1 : 0 }).where(eq(tbProduct.productId, productId));
  });
}

/** Arsipkan produk NONAKTIF (biasanya yang sudah pernah dipesan sehingga tidak bisa dihapus). */
export async function archiveProduct(productId: number) {
  await db.transaction(async (tx) => {
    const product = await getProductForUpdate(tx, productId);
    if (product.archivedAt) throw new ServiceError("Produk ini sudah diarsip.");
    if (product.isActive) throw new ServiceError("Nonaktifkan produk dulu sebelum diarsip.");
    await tx
      .update(tbProduct)
      .set({ archivedAt: formatDateTimeData(new Date()) })
      .where(eq(tbProduct.productId, productId));
  });
}

/** Pulihkan produk dari arsip (tetap nonaktif). Kategorinya harus tidak diarsip. */
export async function restoreProduct(productId: number) {
  await db.transaction(async (tx) => {
    const product = await getProductForUpdate(tx, productId);
    if (!product.archivedAt) throw new ServiceError("Produk ini tidak diarsip.");
    if (product.categoryArchivedAt) throw new ServiceError("Kategorinya juga diarsip. Pulihkan kategorinya dulu.");
    await tx.update(tbProduct).set({ archivedAt: null }).where(eq(tbProduct.productId, productId));
  });
}

/** Hapus hanya jika belum pernah dipesan dan bukan isi paket lain (isi paketnya sendiri ikut terhapus). */
export async function deleteProduct(productId: number) {
  try {
    const [result] = await db.delete(tbProduct).where(eq(tbProduct.productId, productId));
    if (result.affectedRows === 0) throw new ServiceError("Produk tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, {
      referenced: "Produk sudah pernah dipesan atau menjadi isi paket. Nonaktifkan lalu arsipkan saja.",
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

/**
 * Simpan urutan tampil produk di satu kategori. `productIds` harus berisi tepat semua
 * produk yang berada langsung di kategori itu (aktif maupun nonaktif), dari atas ke bawah.
 * updated_at tidak ikut berubah: urutan bukan perubahan isi produk.
 */
export async function reorderProducts(input: ReorderProductsInput) {
  const { categoryId, productIds } = reorderProductsSchema.parse(input);
  await db.transaction(async (tx) => {
    const current = await tx
      .select({ productId: tbProduct.productId })
      .from(tbProduct)
      .where(eq(tbProduct.categoryId, categoryId))
      .for("update");
    const currentIds = new Set(current.map((row) => row.productId));
    if (current.length !== productIds.length || !productIds.every((productId) => currentIds.has(productId))) {
      throw new ServiceError("Daftar produk di kategori ini berubah. Muat ulang halaman lalu coba lagi.");
    }
    for (const [index, productId] of productIds.entries()) {
      await tx
        .update(tbProduct)
        .set({ sortOrder: index + 1, updatedAt: sql`${tbProduct.updatedAt}` })
        .where(eq(tbProduct.productId, productId));
    }
  });
}
