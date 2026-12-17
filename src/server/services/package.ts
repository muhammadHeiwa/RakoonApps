import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { packageItemSchema, type PackageItemInput } from "@/lib/validation/master";
import { db } from "@/server/db";
import { tbCategory, tbPackageItem, tbPatch, tbProduct } from "@/server/db/schema";
import type { CatalogProduct } from "@/lib/catalog";
import { ServiceError, toServiceError } from "./errors";
import { getCatalog } from "./pricelist";

/** Isi sebuah paket beserta info produknya. */
export async function getPackageItems(packageId: number) {
  return db
    .select({
      itemProductId: tbPackageItem.itemProductId,
      qty: tbPackageItem.qty,
      productName: tbProduct.productName,
      serviceType: tbProduct.serviceType,
      unit: tbProduct.unit,
      price: tbProduct.price,
      isManualPrice: tbProduct.isManualPrice,
      isActive: tbProduct.isActive,
      patchVersion: tbPatch.version,
    })
    .from(tbPackageItem)
    .innerJoin(tbProduct, eq(tbProduct.productId, tbPackageItem.itemProductId))
    .leftJoin(tbPatch, eq(tbPatch.patchId, tbProduct.patchId))
    .where(eq(tbPackageItem.packageId, packageId))
    // Urutan saat ditambahkan (sort_order), nama hanya sebagai pemecah seri.
    .orderBy(asc(tbPackageItem.sortOrder), asc(tbProduct.productName));
}

/**
 * Produk yang boleh menjadi isi paket, dalam bentuk katalog (kartu): hanya produk aktif
 * (view_active_pricelist) dari game yang sama, bukan paket, bukan paket itu sendiri.
 */
export async function listPackageItemCandidates(packageId: number, gameId: number): Promise<CatalogProduct[]> {
  const catalog = await getCatalog(gameId);
  return catalog.filter((product) => product.serviceType !== "package" && product.productId !== packageId);
}

async function getProductWithGame(productId: number) {
  const [row] = await db
    .select({
      productId: tbProduct.productId,
      serviceType: tbProduct.serviceType,
      isActive: tbProduct.isActive,
      gameId: tbCategory.gameId,
    })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .where(eq(tbProduct.productId, productId))
    .limit(1);
  return row ?? null;
}

/**
 * Tambah item ke paket (masuk paling bawah: sort_order = MAX + 1), atau ubah qty bila sudah ada
 * (posisinya tetap).
 */
export async function upsertPackageItem(packageId: number, input: PackageItemInput) {
  const data = packageItemSchema.parse(input);
  const pkg = await getProductWithGame(packageId);
  if (!pkg) throw new ServiceError("Paket tidak ditemukan.");
  if (pkg.serviceType !== "package") throw new ServiceError("Produk ini bukan bertipe paket.");
  if (data.itemProductId === packageId) throw new ServiceError("Paket tidak bisa berisi dirinya sendiri.");

  const item = await getProductWithGame(data.itemProductId);
  if (!item) throw new ServiceError("Produk isi tidak ditemukan.");
  if (item.serviceType === "package") throw new ServiceError("Paket tidak bisa berisi paket lain.");
  if (item.gameId !== pkg.gameId) throw new ServiceError("Isi paket harus dari game yang sama.");

  try {
    await db.transaction(async (tx) => {
      // Kunci baris paket agar dua penambahan bersamaan tidak mendapat posisi yang sama.
      await tx.select({ id: tbProduct.productId }).from(tbProduct).where(eq(tbProduct.productId, packageId)).for("update");
      const [existing] = await tx
        .select({ qty: tbPackageItem.qty })
        .from(tbPackageItem)
        .where(and(eq(tbPackageItem.packageId, packageId), eq(tbPackageItem.itemProductId, data.itemProductId)))
        .limit(1);

      if (existing) {
        await tx
          .update(tbPackageItem)
          .set({ qty: data.qty })
          .where(and(eq(tbPackageItem.packageId, packageId), eq(tbPackageItem.itemProductId, data.itemProductId)));
        return;
      }
      // Produk nonaktif yang sudah ada di paket masih boleh diubah qty-nya, tetapi tidak bisa ditambahkan baru.
      if (item.isActive !== 1) throw new ServiceError("Produk nonaktif tidak bisa ditambahkan ke paket.");
      const [last] = await tx
        .select({ max: sql<number>`COALESCE(MAX(${tbPackageItem.sortOrder}), 0)`.mapWith(Number) })
        .from(tbPackageItem)
        .where(eq(tbPackageItem.packageId, packageId));
      await tx
        .insert(tbPackageItem)
        .values({ packageId, itemProductId: data.itemProductId, qty: data.qty, sortOrder: (last?.max ?? 0) + 1 });
    });
  } catch (err) {
    throw toServiceError(err);
  }
}

export async function removePackageItem(packageId: number, itemProductId: number) {
  const [result] = await db
    .delete(tbPackageItem)
    .where(and(eq(tbPackageItem.packageId, packageId), eq(tbPackageItem.itemProductId, itemProductId)));
  if (result.affectedRows === 0) throw new ServiceError("Item paket tidak ditemukan.");
}
