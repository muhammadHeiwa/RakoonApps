/**
 * Tes integrasi pricelist publik terhadap db_toko_joki_test.
 * Asersi dibuat tahan terhadap data yang ditambahkan file tes lain.
 */
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { getPublicPricelist, listPublicGames } from "./pricelist";

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

describe("pricelist publik", () => {
  it("menampilkan game aktif yang punya produk", async () => {
    const games = await listPublicGames();
    expect(games.map((g) => g.gameCode)).toContain("HSR");
  });

  it("hanya produk aktif, urut pohon kategori, dengan isi paket", async () => {
    const products = await getPublicPricelist(1);
    const ids = products.map((p) => p.productId);

    expect(ids).not.toContain(4); // MOC 4.7: produk nonaktif (patch lama)
    expect(products[0]?.topCategory).toBe("Exploring");
    expect(products.find((p) => p.productId === 1)).toMatchObject({
      category: "Exploring > Planet A",
      price: "10000.00",
      isManualPrice: false,
      packageItems: [],
    });
    expect(products.find((p) => p.productId === 14)).toMatchObject({ isManualPrice: true, price: null });
    expect(products.find((p) => p.productId === 12)).toMatchObject({ unit: "day", minQty: 7 });

    const pkg = products.find((p) => p.serviceType === "package" && p.packageItems.length > 0);
    expect(pkg).toBeDefined();
    // isi bertipe per hari ditampilkan lebih dulu
    expect(pkg!.packageItems[0]?.unit).toBe("day");

    // tidak ada kolom internal yang ikut terkirim ke browser
    expect(Object.keys(products[0]!)).not.toContain("categoryId");
  });
});
