import { describe, expect, it } from "vitest";
import { catalogPriceLabel, groupCatalog, searchCatalog, subCategoryOf, type CatalogProduct } from "./catalog";

const make = (productId: number, productName: string, category: string, extra: Partial<CatalogProduct> = {}): CatalogProduct => ({
  productId,
  productName,
  category,
  topCategory: category.split(" > ")[0]!,
  serviceType: "one_time",
  progressTracking: "none",
  unit: "item",
  price: "10000.00",
  isManualPrice: false,
  minQty: 1,
  patch: null,
  description: null,
  imageUrl: null,
  packageItems: [],
  ...extra,
});

const products = [
  make(1, "Area 1", "Exploring > Planet A"),
  make(2, "Area 8", "Exploring > Planet A"),
  make(3, "Area 1", "Exploring > Planet B > Zona 1"),
  make(12, "Daily", "Daily", { serviceType: "duration", unit: "day", price: "3000.00", minQty: 7 }),
  make(15, "Paket Full", "Paket Patch", {
    serviceType: "package",
    price: "350000.00",
    packageItems: [{ productName: "MOC 4.8 Starward", qty: 1, unit: "item" }],
  }),
];

describe("katalog", () => {
  it("mengelompokkan per kategori teratas lalu subkategori, urutan dipertahankan", () => {
    const sections = groupCatalog(products);
    expect(sections.map((s) => s.topCategory)).toEqual(["Exploring", "Daily", "Paket Patch"]);
    expect(sections[0]!.groups.map((g) => [g.subCategory, g.products.length])).toEqual([
      ["Planet A", 2],
      ["Planet B › Zona 1", 1],
    ]);
    expect(subCategoryOf(products[3]!)).toBe("");
  });

  it("mencari nama, kategori, dan isi paket", () => {
    expect(searchCatalog(products, "planet b").map((p) => p.productId)).toEqual([3]);
    expect(searchCatalog(products, "starward").map((p) => p.productId)).toEqual([15]);
    expect(searchCatalog(products, "  ")).toHaveLength(5);
  });

  it("label harga", () => {
    expect(catalogPriceLabel(products[3]!)).toBe("Rp3.000 / hari");
    expect(catalogPriceLabel({ price: null, isManualPrice: true, unit: "item" })).toBe("Harga menyesuaikan");
  });
});
