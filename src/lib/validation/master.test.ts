import { describe, expect, it } from "vitest";
import { patchSchema, productSchema, type ProductInput } from "./master";

const baseProduct: ProductInput = {
  categoryId: "2",
  patchId: "",
  productName: "Planet A - Area 9",
  serviceType: "one_time",
  isManualPrice: false,
  price: "10000",
  minQty: "1",
  estimatedHours: "",
  description: "",
  imageUrl: "",
  isActive: true,
};

describe("productSchema", () => {
  it("mengubah input form menjadi data siap simpan", () => {
    expect(productSchema.parse(baseProduct)).toEqual({
      categoryId: 2,
      patchId: null,
      productName: "Planet A - Area 9",
      serviceType: "one_time",
      unit: "item",
      isManualPrice: 0,
      price: "10000",
      minQty: 1,
      estimatedHours: null,
      description: null,
      imageUrl: null,
      isActive: 1,
      progressTracking: "none",
    });
  });

  it("URL gambar opsional, hanya https", () => {
    const parse = (imageUrl: string) => productSchema.safeParse({ ...baseProduct, imageUrl });
    expect(parse(" https://cdn.contoh.com/a.webp ").data?.imageUrl).toBe("https://cdn.contoh.com/a.webp");
    expect(parse("").data?.imageUrl).toBeNull();
    expect(parse("http://contoh.com/a.png").success).toBe(false);
    expect(parse("javascript:alert(1)").success).toBe(false);
    expect(parse("bukan url").success).toBe(false);
    expect(parse(`https://contoh.com/${"a".repeat(500)}`).success).toBe(false);
  });

  it("pelacakan progres sesuai tipe layanan", () => {
    expect(productSchema.parse({ ...baseProduct, serviceType: "duration", minQty: "7" }).progressTracking).toBe("daily");
    expect(productSchema.parse({ ...baseProduct, progressTracking: "weekly" }).progressTracking).toBe("weekly");
    expect(productSchema.safeParse({ ...baseProduct, progressTracking: "daily" }).success).toBe(false);
    expect(productSchema.safeParse({ ...baseProduct, serviceType: "package", progressTracking: "weekly" }).success).toBe(false);
  });

  it("duration selalu per hari", () => {
    expect(productSchema.parse({ ...baseProduct, serviceType: "duration", minQty: "7" }).unit).toBe("day");
  });

  it("harga manual -> price NULL walau diisi", () => {
    const data = productSchema.parse({ ...baseProduct, isManualPrice: true, price: "5000" });
    expect(data.price).toBeNull();
    expect(data.isManualPrice).toBe(1);
  });

  it("harga wajib bila bukan manual, dan harus angka > 0", () => {
    expect(productSchema.safeParse({ ...baseProduct, price: "" }).success).toBe(false);
    expect(productSchema.safeParse({ ...baseProduct, price: "10.000" }).success).toBe(false);
    expect(productSchema.safeParse({ ...baseProduct, price: "0" }).success).toBe(false);
  });

  it("minimal qty paling kecil 1", () => {
    expect(productSchema.safeParse({ ...baseProduct, minQty: "0" }).success).toBe(false);
  });
});

describe("patchSchema", () => {
  it("tanggal selesai tidak boleh sebelum mulai", () => {
    expect(patchSchema.safeParse({ version: "4.9", startDate: "2027-01-14", endDate: "2027-01-01" }).success).toBe(false);
    expect(patchSchema.parse({ version: "4.9", startDate: "2027-01-14", endDate: "" }).endDate).toBeNull();
  });

  it("format versi", () => {
    expect(patchSchema.safeParse({ version: "v4.9", startDate: "2027-01-14", endDate: "" }).success).toBe(false);
  });
});
