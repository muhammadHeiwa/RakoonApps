/** Fungsi murni untuk rolling patch (mudah dites). */

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Ganti versi patch lama di nama produk dengan versi baru, hanya jika berdiri sebagai
 * token versi utuh: "MOC 4.8 Starward" -> "MOC 4.9 Starward", tapi "Area 14.8" tidak berubah.
 */
export function renameForPatch(name: string, oldVersion: string, newVersion: string): string {
  const pattern = new RegExp(`(?<![\\d.])${escapeRegex(oldVersion)}(?![\\d.]*\\d)`, "g");
  return name.replace(pattern, newVersion);
}

export type PackageItemLink = { packageId: number; itemProductId: number; qty: number; sortOrder: number };

/**
 * Salin isi paket untuk paket yang ikut disalin. Item yang juga disalin diarahkan ke id
 * barunya; item lain (mis. Daily dengan patch_id NULL) tetap menunjuk ke id yang sama.
 */
export function remapPackageItems(items: PackageItemLink[], idMap: Map<number, number>): PackageItemLink[] {
  return items
    .filter((item) => idMap.has(item.packageId))
    .map((item) => ({
      packageId: idMap.get(item.packageId)!,
      itemProductId: idMap.get(item.itemProductId) ?? item.itemProductId,
      qty: item.qty,
      sortOrder: item.sortOrder,
    }));
}
