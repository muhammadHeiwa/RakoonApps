import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { addDaysToDateString } from "@/lib/format";
import { rollingPatchSchema, type RollingPatchInput } from "@/lib/validation/master";
import { db } from "@/server/db";
import { tbCategory, tbPackageItem, tbPatch, tbProduct } from "@/server/db/schema";
import { ServiceError, toServiceError } from "./errors";
import { remapPackageItems, renameForPatch } from "./rolling-patch-utils";

/** Produk aktif dari patch lama yang akan disalin, dengan usulan nama baru. */
export async function previewRolling(oldPatchId: number, newVersion: string) {
  const [oldPatch] = await db.select().from(tbPatch).where(eq(tbPatch.patchId, oldPatchId)).limit(1);
  if (!oldPatch) throw new ServiceError("Patch lama tidak ditemukan.");

  const products = await db
    .select({
      productId: tbProduct.productId,
      productName: tbProduct.productName,
      serviceType: tbProduct.serviceType,
      unit: tbProduct.unit,
      price: tbProduct.price,
      isManualPrice: tbProduct.isManualPrice,
      categoryName: tbCategory.categoryName,
    })
    .from(tbProduct)
    .innerJoin(tbCategory, eq(tbCategory.categoryId, tbProduct.categoryId))
    .where(and(eq(tbProduct.patchId, oldPatchId), eq(tbProduct.isActive, 1)))
    .orderBy(asc(tbCategory.sortOrder), asc(tbProduct.sortOrder), asc(tbProduct.productName));

  return {
    oldPatch,
    products: products.map((product) => ({
      ...product,
      newName: newVersion ? renameForPatch(product.productName, oldPatch.version, newVersion) : product.productName,
    })),
  };
}

export type RollingResult = { newPatchId: number; copied: number; packageItemsCopied: number };

/**
 * Rolling patch dalam SATU transaksi:
 * 1. buat patch baru (aktif), tutup patch lama (nonaktif, end_date = mulai baru - 1),
 *    patch aktif lain di game yang sama ikut dinonaktifkan (maks. 1 patch aktif per game);
 * 2. salin produk AKTIF patch lama ke patch baru (nama & harga dari input admin);
 * 3. nonaktifkan semua produk patch lama;
 * 4. salin isi paket, item yang ikut disalin diarahkan ke id barunya.
 * Produk dengan patch_id NULL tidak disentuh.
 */
export async function executeRolling(input: RollingPatchInput): Promise<RollingResult> {
  const data = rollingPatchSchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [oldPatch] = await tx.select().from(tbPatch).where(eq(tbPatch.patchId, data.oldPatchId)).for("update");
      if (!oldPatch) throw new ServiceError("Patch lama tidak ditemukan.");
      if (oldPatch.isActive !== 1) throw new ServiceError("Rolling hanya bisa dari patch yang sedang aktif.");
      if (data.startDate <= oldPatch.startDate) {
        throw new ServiceError(`Tanggal mulai patch baru harus setelah ${oldPatch.startDate}.`);
      }

      // Produk aktif patch lama (dikunci) harus sama persis dengan yang dikirim admin.
      const oldProducts = await tx
        .select()
        .from(tbProduct)
        .where(and(eq(tbProduct.patchId, oldPatch.patchId), eq(tbProduct.isActive, 1)))
        .for("update");
      const overrides = new Map(data.items.map((item) => [item.productId, item]));
      const sameSet =
        overrides.size === data.items.length &&
        oldProducts.length === overrides.size &&
        oldProducts.every((product) => overrides.has(product.productId));
      if (!sameSet) throw new ServiceError("Daftar produk berubah sejak pratinjau dibuat. Muat ulang halaman.");

      // 1. patch
      const [inserted] = await tx.insert(tbPatch).values({
        gameId: oldPatch.gameId,
        version: data.newVersion,
        startDate: data.startDate,
        endDate: null,
        isActive: 1,
      });
      const newPatchId = inserted.insertId;
      await tx
        .update(tbPatch)
        .set({ isActive: 0, endDate: oldPatch.endDate ?? addDaysToDateString(data.startDate, -1) })
        .where(eq(tbPatch.patchId, oldPatch.patchId));
      await tx
        .update(tbPatch)
        .set({ isActive: 0 })
        .where(and(eq(tbPatch.gameId, oldPatch.gameId), ne(tbPatch.patchId, newPatchId), eq(tbPatch.isActive, 1)));

      // 2. salin produk
      const idMap = new Map<number, number>();
      for (const product of oldProducts) {
        const override = overrides.get(product.productId)!;
        const isManual = product.isManualPrice === 1;
        if (!isManual && override.price === null) {
          throw new ServiceError(`Harga "${override.productName}" wajib diisi.`);
        }
        const [copy] = await tx.insert(tbProduct).values({
          categoryId: product.categoryId,
          patchId: newPatchId,
          productName: override.productName,
          sortOrder: product.sortOrder, // produk patch baru menempati posisi yang sama
          serviceType: product.serviceType,
          unit: product.unit,
          progressTracking: product.progressTracking,
          price: isManual ? null : override.price,
          isManualPrice: product.isManualPrice,
          minQty: product.minQty,
          estimatedHours: product.estimatedHours,
          description: product.description,
          // image_url sengaja tidak disalin (keputusan pemilik): produk patch baru tanpa gambar.
          isActive: 1,
        });
        idMap.set(product.productId, copy.insertId);
      }

      // 3. nonaktifkan produk patch lama
      await tx.update(tbProduct).set({ isActive: 0 }).where(eq(tbProduct.patchId, oldPatch.patchId));

      // 4. isi paket
      const packageIds = oldProducts.filter((p) => p.serviceType === "package").map((p) => p.productId);
      let packageItemsCopied = 0;
      if (packageIds.length > 0) {
        const items = await tx.select().from(tbPackageItem).where(inArray(tbPackageItem.packageId, packageIds));
        const remapped = remapPackageItems(items, idMap);
        if (remapped.length > 0) await tx.insert(tbPackageItem).values(remapped);
        packageItemsCopied = remapped.length;
      }

      return { newPatchId, copied: idMap.size, packageItemsCopied };
    });
  } catch (err) {
    throw toServiceError(err, { duplicate: `Versi ${data.newVersion} sudah ada untuk game ini.` });
  }
}
