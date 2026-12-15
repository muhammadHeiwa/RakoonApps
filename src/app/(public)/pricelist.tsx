"use client";

import { CalculatorIcon, CheckIcon, PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatRupiah } from "@/lib/format";
import { addLine, centsToRupiah, removeLine, setLineQty, simulate, unitLabel, type SimLine } from "@/lib/simulator";
import { cn } from "@/lib/utils";
import type { PublicProduct } from "@/server/services/pricelist";
import { SimulatorPanel } from "./simulator-panel";

/** Pricelist + simulasi harga. Semua perhitungan di browser; tidak ada yang dikirim ke server. */
export function Pricelist({ gameName, products }: { gameName: string; products: PublicProduct[] }) {
  const [category, setCategory] = useState<string | null>(null);
  const [lines, setLines] = useState<SimLine[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  const byId = useMemo(() => new Map(products.map((p) => [p.productId, p])), [products]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.topCategory))], [products]);
  const visible = category ? products.filter((p) => p.topCategory === category) : products;
  const result = simulate(lines, byId);

  const panel = (
    <SimulatorPanel
      gameName={gameName}
      result={result}
      onQtyChange={(product, qty) => setLines((current) => setLineQty(current, product, qty))}
      onRemove={(productId) => setLines((current) => removeLine(current, productId))}
      onClear={() => setLines([])}
    />
  );

  return (
    <div className="grid gap-6 pb-24 lg:grid-cols-[minmax(0,1fr)_340px] lg:pb-0">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter kategori">
          {[null, ...categories].map((value) => (
            <button
              key={value ?? "all"}
              type="button"
              aria-pressed={value === category}
              onClick={() => setCategory(value)}
              className={cn(
                "inline-flex min-h-11 items-center rounded-pill border px-4 text-sm font-medium",
                value === category ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface hover:bg-muted",
              )}
            >
              {value ?? "Semua"}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
          {visible.map((product) => (
            <ProductCard
              key={product.productId}
              product={product}
              inSimulation={lines.some((line) => line.productId === product.productId)}
              onAdd={() => setLines((current) => addLine(current, product))}
            />
          ))}
        </div>
      </div>

      {/* Desktop: panel di samping */}
      <aside className="hidden lg:block">
        <div className="sticky top-4">{panel}</div>
      </aside>

      {/* Mobile: bar di bawah + panel dalam dialog */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface p-3 lg:hidden">
        <Button size="lg" className="w-full justify-between" onClick={() => setSheetOpen(true)}>
          <span className="inline-flex items-center gap-2">
            <CalculatorIcon /> Simulasi ({result.rows.length})
          </span>
          <span className="tabular-nums">{centsToRupiah(result.totalCents)}</span>
        </Button>
      </div>
      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent className="top-auto bottom-0 max-h-[85vh] max-w-none translate-y-0 rounded-b-none p-3 lg:hidden">
          <DialogTitle className="sr-only">Simulasi harga</DialogTitle>
          <DialogDescription className="sr-only">Rincian dan perkiraan total simulasi.</DialogDescription>
          {panel}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProductCard({
  product,
  inSimulation,
  onAdd,
}: {
  product: PublicProduct;
  inSimulation: boolean;
  onAdd: () => void;
}) {
  const unit = unitLabel(product.unit);
  // Produk per hari dan paket hanya sekali di simulasi (qty diatur di panel).
  const single = product.unit === "day" || product.serviceType === "package";
  const added = single && inSimulation;

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base leading-snug font-bold">{product.productName}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{product.category}</p>
        </div>
        {product.patch ? <Badge variant="info">Patch {product.patch}</Badge> : null}
      </div>

      {product.packageItems.length > 0 ? (
        <div className="text-[13px]">
          <p className="font-medium">Isi paket:</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {product.packageItems.map((item) => (
              <li key={item.productName}>
                {item.productName}
                {item.unit === "day" || item.qty > 1 ? ` (${item.qty} ${unitLabel(item.unit)})` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-auto flex flex-col gap-3">
        <div>
          {product.isManualPrice || product.price === null ? (
            <p className="font-heading text-lg font-bold">Harga menyesuaikan</p>
          ) : (
            <p className="font-heading text-xl font-extrabold tabular-nums">
              {formatRupiah(product.price)}
              <span className="text-sm font-medium text-muted-foreground"> / {unit}</span>
            </p>
          )}
          {product.minQty > 1 ? (
            <p className="text-xs text-muted-foreground">
              Minimal {product.minQty} {unit}
            </p>
          ) : null}
        </div>
        <Button variant="outline-primary" size="lg" onClick={onAdd} disabled={added}>
          {added ? (
            <>
              <CheckIcon /> Ada di simulasi
            </>
          ) : (
            <>
              <PlusIcon /> Simulasi
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}
