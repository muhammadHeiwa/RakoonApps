"use client";

import * as React from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { formatRupiah } from "@/lib/format";

/** Produk yang bisa dipesan (dari view_active_pricelist). */
export type ProductOption = {
  productId: number;
  productName: string;
  category: string | null;
  serviceType: "one_time" | "duration" | "package";
  unit: "item" | "day";
  price: string | null;
  isManualPrice: number;
  minQty: number;
  patch: string | null;
};

export const unitLabel = (unit: "item" | "day") => (unit === "day" ? "hari" : "item");

export function priceLabel(product: ProductOption) {
  return product.isManualPrice ? "harga manual" : `${formatRupiah(product.price)}/${unitLabel(product.unit)}`;
}

/** Perkiraan subtotal di browser (server tetap menghitung ulang). */
export function estimateSubtotal(product: ProductOption | undefined, qty: string, unitPrice: string): number | null {
  if (!product) return null;
  const q = product.serviceType === "package" ? 1 : Number(qty);
  const price = product.isManualPrice ? Number(unitPrice) : Number(product.price);
  if (!Number.isFinite(q) || !Number.isFinite(price) || q <= 0 || price <= 0) return null;
  return q * price;
}

export function ProductSelect({
  products,
  ...props
}: { products: ProductOption[] } & React.ComponentProps<typeof NativeSelect>) {
  const groups = React.useMemo(() => {
    const map = new Map<string, ProductOption[]>();
    for (const product of products) {
      const key = product.category ?? "Lainnya";
      map.set(key, [...(map.get(key) ?? []), product]);
    }
    return [...map.entries()];
  }, [products]);

  return (
    <NativeSelect {...props}>
      <option value="">Pilih produk</option>
      {groups.map(([category, items]) => (
        <optgroup key={category} label={category}>
          {items.map((product) => (
            <option key={product.productId} value={product.productId}>
              {product.productName} — {priceLabel(product)}
            </option>
          ))}
        </optgroup>
      ))}
    </NativeSelect>
  );
}
