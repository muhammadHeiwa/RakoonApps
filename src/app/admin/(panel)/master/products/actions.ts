"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { CategoryInput, PackageItemInput, ProductInput, ReorderProductsInput } from "@/lib/validation/master";
import { adminAction } from "@/server/action";
import {
  archiveCategory,
  createCategory,
  deleteCategory,
  restoreCategory,
  moveCategory,
  setCategoryActive,
  updateCategory,
} from "@/server/services/category";
import { removePackageItem, upsertPackageItem } from "@/server/services/package";
import {
  archiveProduct,
  createProduct,
  deleteProduct,
  reorderProducts,
  restoreProduct,
  setProductActive,
  updateProduct,
} from "@/server/services/product";

const idSchema = z.number().int().positive();

function revalidateProducts(productId?: number) {
  revalidatePath("/admin/master/products");
  if (productId) revalidatePath(`/admin/master/products/${productId}`);
  revalidatePath("/admin/master/games", "layout");
}

// ------------------------------------------------------------------ kategori
export async function createCategoryAction(gameId: number, input: CategoryInput): Promise<ActionResult> {
  return adminAction(async () => {
    await createCategory(idSchema.parse(gameId), input);
    revalidateProducts();
    return { ok: true, message: "Kategori ditambahkan." };
  });
}

export async function updateCategoryAction(categoryId: number, input: CategoryInput): Promise<ActionResult> {
  return adminAction(async () => {
    await updateCategory(idSchema.parse(categoryId), input);
    revalidateProducts();
    return { ok: true, message: "Kategori diperbarui." };
  });
}

export async function moveCategoryAction(categoryId: number, direction: "up" | "down"): Promise<ActionResult> {
  return adminAction(async () => {
    await moveCategory(idSchema.parse(categoryId), z.enum(["up", "down"]).parse(direction));
    revalidateProducts();
  });
}

export async function setCategoryActiveAction(categoryId: number, active: boolean): Promise<ActionResult> {
  return adminAction(async () => {
    await setCategoryActive(idSchema.parse(categoryId), z.boolean().parse(active));
    revalidateProducts();
    return { ok: true, message: active ? "Kategori diaktifkan." : "Kategori dinonaktifkan." };
  });
}

export async function deleteCategoryAction(categoryId: number): Promise<ActionResult> {
  return adminAction(async () => {
    const result = await deleteCategory(idSchema.parse(categoryId));
    revalidateProducts();
    return { ok: true, message: `Kategori dihapus (${result.categories} kategori, ${result.products} produk).` };
  });
}

export async function archiveCategoryAction(categoryId: number): Promise<ActionResult> {
  return adminAction(async () => {
    const result = await archiveCategory(idSchema.parse(categoryId));
    revalidateProducts();
    return { ok: true, message: `Kategori diarsip (${result.categories} kategori, ${result.products} produk).` };
  });
}

export async function restoreCategoryAction(categoryId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await restoreCategory(idSchema.parse(categoryId));
    revalidateProducts();
    return { ok: true, message: "Kategori dipulihkan dari arsip (masih nonaktif)." };
  });
}

// ------------------------------------------------------------------ produk
export async function createProductAction(input: ProductInput): Promise<ActionResult<number>> {
  return adminAction(async () => {
    const productId = await createProduct(input);
    revalidateProducts();
    return { ok: true, message: "Produk ditambahkan.", data: productId };
  });
}

export async function updateProductAction(productId: number, input: ProductInput): Promise<ActionResult> {
  return adminAction(async () => {
    await updateProduct(idSchema.parse(productId), input);
    revalidateProducts(productId);
    return { ok: true, message: "Produk diperbarui." };
  });
}

export async function setProductActiveAction(productId: number, active: boolean): Promise<ActionResult> {
  return adminAction(async () => {
    await setProductActive(idSchema.parse(productId), z.boolean().parse(active));
    revalidateProducts(productId);
    return { ok: true, message: active ? "Produk diaktifkan." : "Produk dinonaktifkan." };
  });
}

export async function deleteProductAction(productId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await deleteProduct(idSchema.parse(productId));
    revalidateProducts();
    return { ok: true, message: "Produk dihapus." };
  });
}

export async function archiveProductAction(productId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await archiveProduct(idSchema.parse(productId));
    revalidateProducts(productId);
    return { ok: true, message: "Produk diarsip." };
  });
}

export async function restoreProductAction(productId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await restoreProduct(idSchema.parse(productId));
    revalidateProducts(productId);
    return { ok: true, message: "Produk dipulihkan dari arsip (masih nonaktif)." };
  });
}

// ------------------------------------------------------------------ isi paket
export async function upsertPackageItemAction(packageId: number, input: PackageItemInput): Promise<ActionResult> {
  return adminAction(async () => {
    await upsertPackageItem(idSchema.parse(packageId), input);
    revalidateProducts(packageId);
    return { ok: true, message: "Isi paket disimpan." };
  });
}

export async function removePackageItemAction(packageId: number, itemProductId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await removePackageItem(idSchema.parse(packageId), idSchema.parse(itemProductId));
    revalidateProducts(packageId);
    return { ok: true, message: "Item dihapus dari paket." };
  });
}

export async function reorderProductsAction(input: ReorderProductsInput): Promise<ActionResult> {
  return adminAction(async () => {
    await reorderProducts(input);
    revalidateProducts();
    revalidatePath("/");
    return { ok: true, message: "Urutan produk disimpan." };
  });
}
