import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActiveBadge } from "@/components/active-badge";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildCategoryTree, flattenTree } from "@/lib/category-tree";
import { formatDateTimeLabel } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { listCategories } from "@/server/services/category";
import { getPackageItems, listPackageItemCandidates } from "@/server/services/package";
import { getProduct, listPatchOptions } from "@/server/services/product";
import { ProductForm } from "../product-form";
import { PackageItemsEditor } from "./package-items-editor";

export const metadata: Metadata = { title: "Ubah produk" };

/** "35000.00" -> "35000" agar enak diedit. */
const trimDecimal = (value: string | null) => (value === null ? "" : value.replace(/\.00$/, ""));

export default async function EditProductPage({ params }: { params: Promise<{ productId: string }> }) {
  await requireAdmin();
  const productId = Number((await params).productId);
  if (!Number.isInteger(productId) || productId <= 0) notFound();
  const product = await getProduct(productId);
  if (!product) notFound();

  const isPackage = product.serviceType === "package";
  const [categories, patches, packageItems, candidates] = await Promise.all([
    listCategories(product.gameId),
    listPatchOptions(product.gameId),
    isPackage ? getPackageItems(productId) : Promise.resolve([]),
    isPackage ? listPackageItemCandidates(productId, product.gameId) : Promise.resolve([]),
  ]);

  return (
    <>
      <Link
        href={`/admin/master/products?game=${product.gameId}&category=${product.categoryId}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Produk & kategori
      </Link>
      <PageHeader
        title={product.productName}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <ActiveBadge active={product.isActive === 1} />
            {product.archivedAt ? <Badge variant="neutral">Diarsip {formatDateTimeLabel(product.archivedAt)}</Badge> : null}
            Terakhir diubah {formatDateTimeLabel(product.updatedAt)}
          </span>
        }
      />
      <div className="grid gap-4">
        <Card className="max-w-3xl">
          <CardContent className="pt-5">
            <ProductForm
              key={product.updatedAt}
              gameId={product.gameId}
              productId={product.productId}
              categories={flattenTree(
                // Produk yang diarsip tetap boleh disimpan di kategorinya (yang mungkin ikut diarsip).
                buildCategoryTree(product.archivedAt ? categories : categories.filter((c) => !c.archivedAt)),
              )}
              patches={patches}
              defaultValues={{
                categoryId: String(product.categoryId),
                patchId: product.patchId ? String(product.patchId) : "",
                productName: product.productName,
                serviceType: product.serviceType,
                progressTracking: product.progressTracking,
                isManualPrice: product.isManualPrice === 1,
                price: trimDecimal(product.price),
                minQty: String(product.minQty),
                estimatedHours: trimDecimal(product.estimatedHours),
                description: product.description ?? "",
                imageUrl: product.imageUrl ?? "",
                isActive: product.isActive === 1,
              }}
            />
          </CardContent>
        </Card>

        {isPackage ? (
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Isi paket</CardTitle>
              <CardDescription>
                Saat order, paket dipecah menjadi 1 baris paket (berisi harga) + baris per isi dengan harga 0.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-2">
              <PackageItemsEditor
                packageId={product.productId}
                packagePrice={product.price}
                items={packageItems}
                candidates={candidates}
              />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
