"use client";

import { CheckIcon, PackageIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ProductImage } from "@/components/catalog/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { catalogPriceLabel, SERVICE_TYPE_BADGE, unitLabel, type CatalogProduct } from "@/lib/catalog";
import { centsToRupiah, clampQty, lineSubtotalCents } from "@/lib/simulator";
import { QtyStepper } from "./simulator-panel";

/** Modal detail produk: info lengkap, isi paket, pilih qty, lalu tambah/perbarui simulasi. */
export function ProductDetailDialog({
  product,
  currentQty,
  onSave,
  onRemove,
  onClose,
}: {
  product: CatalogProduct;
  /** Qty di simulasi bila produk sudah ada. */
  currentQty: number | null;
  onSave: (qty: number) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(() => clampQty(product, currentQty ?? product.minQty));
  const subtotal = lineSubtotalCents(product, qty);
  const inSimulation = currentQty !== null;

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant={product.serviceType === "package" ? "info" : "neutral"}>{SERVICE_TYPE_BADGE[product.serviceType]}</Badge>
            {product.patch ? <Badge variant="outline">Patch {product.patch}</Badge> : null}
          </div>
          <DialogTitle className="mt-1 text-xl">{product.productName}</DialogTitle>
          <DialogDescription>{product.category.replaceAll(" > ", " › ")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {product.imageUrl ? (
            <ProductImage src={product.imageUrl} alt={product.productName} className="aspect-video w-full rounded-control" />
          ) : null}

          {product.description ? (
            <p className="text-sm whitespace-pre-line text-foreground/90">{product.description}</p>
          ) : null}

          <div className="rounded-control bg-muted px-4 py-3">
            <p className="font-heading text-2xl font-extrabold tabular-nums">{catalogPriceLabel(product)}</p>
            {product.minQty > 1 ? (
              <p className="text-sm text-muted-foreground">
                Minimal {product.minQty} {unitLabel(product.unit)}
              </p>
            ) : null}
            {product.isManualPrice ? (
              <p className="mt-1 text-sm text-muted-foreground">Harga dikonfirmasi admin dan tidak masuk total simulasi.</p>
            ) : null}
          </div>

          {product.packageItems.length > 0 ? (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                <PackageIcon className="size-4" /> Isi paket
              </p>
              <ul className="flex flex-col divide-y divide-border rounded-control border border-border text-sm">
                {product.packageItems.map((item) => (
                  <li key={item.productName} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="inline-flex items-center gap-2">
                      <CheckIcon className="size-4 text-primary" /> {item.productName}
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {item.qty} {unitLabel(item.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mb-1 text-[13px] font-medium">Jumlah</p>
              <QtyStepper product={product} qty={qty} onChange={(next) => setQty(clampQty(product, next))} />
            </div>
            <div className="text-right">
              <p className="text-[13px] text-muted-foreground">Subtotal</p>
              <p className="font-heading text-lg font-extrabold tabular-nums">
                {subtotal === null ? "Menyesuaikan" : centsToRupiah(subtotal)}
              </p>
            </div>
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          {inSimulation ? (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="text-destructive"
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              <Trash2Icon /> Hapus dari simulasi
            </Button>
          ) : (
            <span />
          )}
          <Button
            type="button"
            size="lg"
            onClick={() => {
              onSave(qty);
              onClose();
            }}
          >
            {inSimulation ? (
              <>
                <CheckIcon /> Perbarui simulasi
              </>
            ) : (
              <>
                <PlusIcon /> Tambah ke simulasi
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
