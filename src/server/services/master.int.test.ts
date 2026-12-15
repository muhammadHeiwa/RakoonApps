/**
 * Tes integrasi master data terhadap database tes (db_toko_joki_test, dibuat ulang
 * dari database/db_toko_joki.sql setiap kali tes dijalankan).
 */
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { tbPackageItem, tbPatch, tbProduct, viewActivePricelist } from "@/server/db/schema";
import { createCategory, deleteCategory, listCategories, moveCategory, updateCategory } from "./category";
import { createGame, deleteGame } from "./game";
import { listPackageItemCandidates, removePackageItem, upsertPackageItem } from "./package";
import { activatePatch, createPatch, deletePatch, listPatches } from "./patch";
import { getCatalog } from "./pricelist";
import { createProduct, deleteProduct, reorderProducts, updateProduct } from "./product";
import { executeRolling, previewRolling } from "./rolling-patch";

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

const product = (categoryId: number, overrides: Record<string, unknown> = {}) => ({
  categoryId: String(categoryId),
  patchId: "",
  productName: "Produk tes",
  serviceType: "one_time" as const,
  isManualPrice: false,
  price: "10000",
  minQty: "1",
  estimatedHours: "",
  description: "",
  isActive: true,
  ...overrides,
});

describe("game & patch", () => {
  it("patch pertama langsung aktif, berikutnya nonaktif; aktivasi menjaga satu patch aktif", async () => {
    const gameId = await createGame({ gameCode: "tst", gameName: "Game Tes" });
    const p1 = await createPatch(gameId, { version: "1.0", startDate: "2026-01-01", endDate: "" });
    const p2 = await createPatch(gameId, { version: "1.1", startDate: "2026-02-01", endDate: "" });
    expect(p1.isActive).toBe(true);
    expect(p2.isActive).toBe(false);

    await activatePatch(p2.patchId);
    const patches = await listPatches(gameId);
    expect(patches.filter((p) => p.isActive === 1).map((p) => p.version)).toEqual(["1.1"]);

    await expect(createPatch(gameId, { version: "1.1", startDate: "2026-03-01", endDate: "" })).rejects.toThrow(
      "Versi 1.1 sudah ada",
    );
    await expect(createGame({ gameCode: "TST", gameName: "Duplikat" })).rejects.toThrow("sudah dipakai");

    // game dengan patch tidak bisa dihapus; patch tanpa produk bisa
    await expect(deleteGame(gameId)).rejects.toThrow("Nonaktifkan saja");
    await deletePatch(p1.patchId);
  });
});

describe("kategori", () => {
  it("mencegah siklus dan induk dari game lain, mengurutkan saudara", async () => {
    const gameId = await createGame({ gameCode: "CAT", gameName: "Game Kategori" });
    const root = await createCategory(gameId, { categoryName: "Root", parentId: "" });
    const child = await createCategory(gameId, { categoryName: "Child", parentId: String(root) });
    const grandchild = await createCategory(gameId, { categoryName: "Grandchild", parentId: String(child) });

    await expect(updateCategory(root, { categoryName: "Root", parentId: String(grandchild) })).rejects.toThrow(
      "sub-kategorinya",
    );
    await expect(createCategory(gameId, { categoryName: "X", parentId: "1" })).rejects.toThrow("game yang sama");

    const second = await createCategory(gameId, { categoryName: "Root 2", parentId: "" });
    await moveCategory(second, "up");
    const roots = (await listCategories(gameId)).filter((c) => c.parentId === null);
    expect(roots.sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.categoryName)).toEqual(["Root 2", "Root"]);

    await expect(deleteCategory(child)).rejects.toThrow("sub-kategori");
    await deleteCategory(grandchild);
  });
});

describe("produk & paket", () => {
  it("patch harus dari game yang sama dengan kategori", async () => {
    const gameId = await createGame({ gameCode: "PRD", gameName: "Game Produk" });
    const cat = await createCategory(gameId, { categoryName: "Kat", parentId: "" });
    // patch 2 = HSR 4.8
    await expect(createProduct(product(cat, { patchId: "2" }))).rejects.toThrow("game yang sama");
  });

  it("aturan paket: tidak bersarang, game sama, tipe tidak bisa diubah selama ada isi", async () => {
    // kategori 14 = HSR "Paket Patch", produk 12 = Daily, produk 15 = paket 4.8
    const pkg = await createProduct(product(14, { productName: "Paket Tes", serviceType: "package", price: "100000" }));
    await upsertPackageItem(pkg, { itemProductId: "12", qty: "7" });
    await upsertPackageItem(pkg, { itemProductId: "12", qty: "14" }); // ubah qty
    const items = await db.select().from(tbPackageItem).where(eq(tbPackageItem.packageId, pkg));
    expect(items).toEqual([{ packageId: pkg, itemProductId: 12, qty: 14 }]);

    await expect(upsertPackageItem(pkg, { itemProductId: "15", qty: "1" })).rejects.toThrow("paket lain");
    await expect(upsertPackageItem(pkg, { itemProductId: String(pkg), qty: "1" })).rejects.toThrow("dirinya sendiri");

    // produk nonaktif: tidak muncul di pilihan dan tidak bisa ditambahkan baru
    const inactive = await createProduct(product(14, { productName: "Produk Nonaktif", isActive: false }));
    const candidates = await listPackageItemCandidates(pkg, 1);
    expect(candidates.some((c) => c.productId === 12)).toBe(true);
    expect(candidates.some((c) => c.productId === inactive || c.productId === pkg || c.serviceType === "package")).toBe(false);
    await expect(upsertPackageItem(pkg, { itemProductId: String(inactive), qty: "1" })).rejects.toThrow("nonaktif");
    await deleteProduct(inactive);
    await expect(updateProduct(pkg, product(14, { productName: "Paket Tes", serviceType: "one_time" }))).rejects.toThrow(
      "Kosongkan isi paket",
    );
    // produk 12 menjadi isi paket -> tidak bisa dijadikan paket
    await expect(
      updateProduct(12, product(12, { productName: "Daily", serviceType: "package", price: "3000" })),
    ).rejects.toThrow("isi paket lain");

    await removePackageItem(pkg, 12);
    await deleteProduct(pkg);
  });

  it("produk yang sudah dipesan tidak bisa dihapus", async () => {
    await expect(deleteProduct(5)).rejects.toThrow("Nonaktifkan saja");
  });
});

describe("urutan produk di pricelist", () => {
  const sortOf = async (productId: number) =>
    (await db.select().from(tbProduct).where(eq(tbProduct.productId, productId)))[0]!;
  const dailyOrder = async () =>
    (await getCatalog(1)).filter((p) => p.category === "Daily").map((p) => p.productId);

  it("data lama diurutkan menurut nama; produk baru di akhir; urutan bisa diatur", async () => {
    // kategori 12 = Daily: 12 "Daily", 13 "Daily + Weekly Quest"
    expect((await sortOf(12)).sortOrder).toBe(1);
    expect((await sortOf(13)).sortOrder).toBe(2);

    const added = await createProduct(
      product(12, { productName: "AAA Daily Baru", serviceType: "duration", price: "5000", minQty: "7" }),
    );
    expect((await sortOf(added)).sortOrder).toBe(3); // di akhir meski abjadnya paling awal
    expect(await dailyOrder()).toEqual([12, 13, added]);

    const before = await sortOf(12);
    await reorderProducts({ categoryId: 12, productIds: [added, 13, 12] });
    expect(await dailyOrder()).toEqual([added, 13, 12]);
    expect((await sortOf(12)).updatedAt).toBe(before.updatedAt); // urutan tidak mengubah updated_at

    await expect(reorderProducts({ categoryId: 12, productIds: [13, 12] })).rejects.toThrow("berubah");
    await expect(reorderProducts({ categoryId: 12, productIds: [13, 13, 12] })).rejects.toThrow("dobel");

    // pindah kategori -> paling bawah di kategori baru (13 = Build, berisi 1 produk)
    await updateProduct(
      added,
      product(13, { productName: "AAA Daily Baru", serviceType: "duration", price: "5000", minQty: "7" }),
    );
    expect((await sortOf(added)).sortOrder).toBe(2);

    await deleteProduct(added);
    await reorderProducts({ categoryId: 12, productIds: [12, 13] });
    expect(await dailyOrder()).toEqual([12, 13]);
  });
});

describe("rolling patch HSR 4.8 -> 4.9", () => {
  it("menyalin produk aktif, menonaktifkan yang lama, dan memetakan isi paket", async () => {
    const preview = await previewRolling(2, "4.9");
    expect(preview.products.map((p) => p.productId).sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10, 15]);
    expect(preview.products.find((p) => p.productId === 15)?.newName).toBe("Paket Full Patch 4.9");

    await expect(
      executeRolling({ oldPatchId: 2, newVersion: "4.9", startDate: "2027-01-14", items: [] }),
    ).rejects.toThrow("Daftar produk berubah");

    const result = await executeRolling({
      oldPatchId: 2,
      newVersion: "4.9",
      startDate: "2027-01-14",
      items: preview.products.map((p) => ({
        productId: p.productId,
        productName: p.newName,
        price: p.productId === 15 ? "375000" : p.price,
      })),
    });
    expect(result.copied).toBe(7);
    expect(result.packageItemsCopied).toBe(6);

    const [oldPatch] = await db.select().from(tbPatch).where(eq(tbPatch.patchId, 2));
    expect(oldPatch).toMatchObject({ isActive: 0, endDate: "2027-01-13" });
    const active = await db.select().from(tbPatch).where(and(eq(tbPatch.gameId, 1), eq(tbPatch.isActive, 1)));
    expect(active.map((p) => p.version)).toEqual(["4.9"]);

    const oldProducts = await db.select().from(tbProduct).where(eq(tbProduct.patchId, 2));
    expect(oldProducts.every((p) => p.isActive === 0)).toBe(true);

    const newProducts = await db.select().from(tbProduct).where(eq(tbProduct.patchId, result.newPatchId));
    // salinan menempati urutan yang sama dengan produk lamanya
    const oldMoc = oldProducts.find((p) => p.productId === 5)!;
    expect(newProducts.find((p) => p.productName === "MOC 4.9 Starward")?.sortOrder).toBe(oldMoc.sortOrder);
    const newPackage = newProducts.find((p) => p.serviceType === "package")!;
    expect(newPackage).toMatchObject({ productName: "Paket Full Patch 4.9", price: "375000.00", isActive: 1 });

    const pkgItems = await db.select().from(tbPackageItem).where(eq(tbPackageItem.packageId, newPackage.productId));
    const newIds = new Set(newProducts.map((p) => p.productId));
    // Daily + Weekly (13, patch NULL) tetap; 5 item patch diarahkan ke salinan 4.9
    expect(pkgItems.find((i) => i.itemProductId === 13)?.qty).toBe(42);
    expect(pkgItems.filter((i) => newIds.has(i.itemProductId))).toHaveLength(5);

    // Produk tanpa patch tidak tersentuh
    const untouched = await db.select().from(tbProduct).where(inArray(tbProduct.productId, [1, 12, 13, 14]));
    expect(untouched.every((p) => p.isActive === 1 && p.patchId === null)).toBe(true);

    // Pricelist publik hanya berisi patch 4.9
    const pricelist = await db.select().from(viewActivePricelist);
    const patches = new Set(pricelist.map((r) => r.patch).filter(Boolean));
    expect([...patches]).toEqual(["4.9"]);
    expect(pricelist.some((r) => r.productName === "MOC 4.9 Starward")).toBe(true);
  });
});
