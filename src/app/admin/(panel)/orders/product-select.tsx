/** Helper item order di form admin. Pemilih produk ada di components/catalog/product-picker. */
import type { CatalogProduct } from "@/lib/catalog";

export { unitLabel } from "@/lib/catalog";

/** Produk yang bisa dipesan = katalog aktif (view_active_pricelist). */
export type ProductOption = CatalogProduct;

/** Perkiraan subtotal di browser (server tetap menghitung ulang). */
export function estimateSubtotal(product: ProductOption | undefined, qty: string, unitPrice: string): number | null {
  if (!product) return null;
  const q = product.serviceType === "package" ? 1 : Number(qty);
  const price = product.isManualPrice ? Number(unitPrice) : Number(product.price);
  if (!Number.isFinite(q) || !Number.isFinite(price) || q <= 0 || price <= 0) return null;
  return q * price;
}
