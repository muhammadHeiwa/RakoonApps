/**
 * Katalog produk aktif (sumber: view_active_pricelist + isi paket).
 * Dipakai bersama oleh pricelist publik dan pemilih produk di input order admin.
 * Aman dipakai di client dan server.
 */
import type { ProgressTracking, ServiceType, Unit } from "./constants";
import { formatRupiah } from "./format";

export type PackageContentItem = { productName: string; qty: number; unit: Unit };

export type CatalogProduct = {
  productId: number;
  productName: string;
  /** Jalur kategori lengkap, mis. "Exploring > Planet A". */
  category: string;
  /** Kategori teratas, untuk chip filter. */
  topCategory: string;
  serviceType: ServiceType;
  /** Pelacakan progres (harian/mingguan butuh tanggal mulai saat order). */
  progressTracking: ProgressTracking;
  unit: Unit;
  /** DECIMAL dari DB ("3000.00"); null bila harga manual. */
  price: string | null;
  isManualPrice: boolean;
  minQty: number;
  patch: string | null;
  /** Deskripsi produk (teks biasa, baris baru dipertahankan); null bila kosong. */
  description: string | null;
  /** URL gambar produk (https); null bila tidak ada. */
  imageUrl: string | null;
  packageItems: PackageContentItem[];
};

export const unitLabel = (unit: Unit) => (unit === "day" ? "hari" : "item");

export const SERVICE_TYPE_BADGE: Record<ServiceType, string> = {
  one_time: "Sekali jalan",
  duration: "Per hari",
  package: "Paket",
};

/** "Rp3.000 / hari" atau "Harga menyesuaikan". */
export function catalogPriceLabel(product: Pick<CatalogProduct, "price" | "isManualPrice" | "unit">): string {
  if (product.isManualPrice || product.price === null) return "Harga menyesuaikan";
  return `${formatRupiah(product.price)} / ${unitLabel(product.unit)}`;
}

/** "Exploring > Planet A" -> "Planet A" (bagian setelah kategori teratas); "" bila langsung di kategori teratas. */
export function subCategoryOf(product: Pick<CatalogProduct, "category">): string {
  return product.category.split(" > ").slice(1).join(" › ");
}

export function searchCatalog(products: CatalogProduct[], query: string): CatalogProduct[] {
  const q = query.trim().toLowerCase();
  if (!q) return products;
  return products.filter(
    (p) =>
      p.productName.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.packageItems.some((item) => item.productName.toLowerCase().includes(q)),
  );
}

export type CatalogSection = {
  topCategory: string;
  groups: { subCategory: string; products: CatalogProduct[] }[];
};

/**
 * Kelompokkan per kategori teratas lalu subkategori, mempertahankan urutan masukan
 * (katalog sudah diurutkan mengikuti pohon kategori di server).
 */
export function groupCatalog(products: CatalogProduct[]): CatalogSection[] {
  const sections: CatalogSection[] = [];
  for (const product of products) {
    let section = sections.find((s) => s.topCategory === product.topCategory);
    if (!section) {
      section = { topCategory: product.topCategory, groups: [] };
      sections.push(section);
    }
    const sub = subCategoryOf(product);
    let group = section.groups.find((g) => g.subCategory === sub);
    if (!group) {
      group = { subCategory: sub, products: [] };
      section.groups.push(group);
    }
    group.products.push(product);
  }
  return sections;
}

export const topCategoriesOf = (products: CatalogProduct[]) => [...new Set(products.map((p) => p.topCategory))];

/** Tanggal mulai dipakai oleh produk yang dilacak progresnya (harian/mingguan) dan oleh paket (untuk isinya). */
export function needsStartDate(product: Pick<CatalogProduct, "serviceType" | "progressTracking">): boolean {
  return product.serviceType === "package" || product.progressTracking !== "none";
}

/** Keterangan field tanggal mulai di form order. */
export function startDateHint(product: Pick<CatalogProduct, "serviceType" | "progressTracking">): string | undefined {
  if (product.serviceType === "package") return "Dipakai untuk isi paket harian/mingguan.";
  if (product.progressTracking === "weekly") return "Minggu 1 dimulai tanggal ini; qty = jumlah minggu.";
  return undefined;
}
