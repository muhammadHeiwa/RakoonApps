import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import { packageItemSchema, type PackageItemInput } from "@/lib/validation/master";
import { db } from "@/server/db";
import { tbCategory, tbPackageItem, tbPatch, tbProduct } from "@/server/db/schema";
import { ServiceError, toServiceError } from "./errors";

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
    .orderBy(asc(tbProduct.productName));
}

/** Produk yang boleh menjadi isi paket: game sama, bukan paket, bukan paket itu sendiri. */
export async function listPackageItemCandidates(packageId: number, gameId: number) {
  return db
    .select({
      productId: tbProduct.productId,
      productName: tbProduct.productName,
      unit: tbProduct.unit,
      isActive: tbProduct.isActive,
      patchVersion: tbPatch.version,
    })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .leftJoin(tbPatch, eq(tbPatch.patchId, tbProduct.patchId))
    .where(
      and(eq(tbCategory.gameId, gameId), ne(tbProduct.serviceType, "package"), ne(tbProduct.productId, packageId)),
    )
    .orderBy(asc(tbProduct.isActive), asc(tbProduct.productName));
}

async function getProductWithGame(productId: number) {
  const [row] = await db
    .select({ productId: tbProduct.productId, serviceType: tbProduct.serviceType, gameId: tbCategory.gameId })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .where(eq(tbProduct.productId, productId))
    .limit(1);
  return row ?? null;
}

/** Tambah item ke paket, atau ubah qty bila sudah ada. */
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
    await db
      .insert(tbPackageItem)
      .values({ packageId, itemProductId: data.itemProductId, qty: data.qty })
      .onDuplicateKeyUpdate({ set: { qty: data.qty } });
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
