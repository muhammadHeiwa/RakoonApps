/**
 * Fungsi murni untuk menyusun baris tb_order_detail dari item order (mudah dites).
 * Aturan: nama & harga disalin dari produk; harga manual diisi admin; qty >= min_qty;
 * paket qty 1 dan dipecah menjadi 1 baris paket (berisi harga) + baris anak (harga 0).
 */
import { isTracked, trackedEndDate } from "@/lib/progress";
import type { ProgressTracking, ServiceType, Unit } from "@/lib/constants";

export type OrderableProduct = {
  productId: number;
  productName: string;
  serviceType: ServiceType;
  progressTracking: ProgressTracking;
  unit: Unit;
  price: string | null;
  isManualPrice: number;
  minQty: number;
};

export type PackageContent = {
  packageId: number;
  itemProductId: number;
  productName: string;
  serviceType: ServiceType;
  progressTracking: ProgressTracking;
  qty: number;
};

export type ItemRequest = {
  productId: number;
  qty: number;
  unitPrice: string | null;
  startDate: string | null;
};

export type DetailLine = {
  productId: number;
  productName: string;
  unitPrice: string;
  qty: number;
  startDate: string | null;
  endDate: string | null;
};

export type PlannedItem = { line: DetailLine; children: DetailLine[] };

export class ItemRuleError extends Error {}

export function planOrderItem(
  item: ItemRequest,
  product: OrderableProduct | undefined,
  packageContents: PackageContent[],
): PlannedItem {
  if (!product) throw new ItemRuleError("Produk tidak tersedia (nonaktif atau bukan dari game order ini).");

  let unitPrice: string;
  if (product.isManualPrice === 1) {
    if (item.unitPrice === null) throw new ItemRuleError(`Harga "${product.productName}" wajib diisi (harga manual).`);
    unitPrice = item.unitPrice;
  } else {
    if (product.price === null) throw new ItemRuleError(`Harga "${product.productName}" belum diatur.`);
    unitPrice = product.price;
  }

  if (product.serviceType === "package") {
    if (item.qty !== 1) throw new ItemRuleError(`Qty paket "${product.productName}" harus 1.`);
    const contents = packageContents.filter((c) => c.packageId === product.productId);
    if (contents.length === 0) throw new ItemRuleError(`Paket "${product.productName}" belum punya isi.`);
    return {
      line: {
        productId: product.productId,
        productName: product.productName,
        unitPrice,
        qty: 1,
        startDate: item.startDate,
        endDate: null,
      },
      children: contents.map((c) => {
        // Isi paket yang dilacak (harian/mingguan) mulai bersamaan dengan paketnya.
        const startDate = isTracked(c.progressTracking) ? item.startDate : null;
        return {
          productId: c.itemProductId,
          productName: c.productName,
          unitPrice: "0",
          qty: c.qty,
          startDate,
          endDate: trackedEndDate(c.progressTracking, startDate, c.qty),
        };
      }),
    };
  }

  if (item.qty < product.minQty) {
    const unit = product.unit === "day" ? "hari" : "item";
    throw new ItemRuleError(`Qty "${product.productName}" minimal ${product.minQty} ${unit}.`);
  }
  return {
    line: {
      productId: product.productId,
      productName: product.productName,
      unitPrice,
      qty: item.qty,
      startDate: item.startDate,
      endDate: trackedEndDate(product.progressTracking, item.startDate, item.qty),
    },
    children: [],
  };
}
