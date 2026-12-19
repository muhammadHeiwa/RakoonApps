"use client";

import { CalculatorIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { CatalogSections, CatalogToolbar, useCatalogFilter } from "@/components/catalog/catalog-browser";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { CatalogProduct } from "@/lib/catalog";
import { centsToRupiah, removeLine, setLineQty, simulate, unitLabel, upsertLine, type SimLine } from "@/lib/simulator";
import { CheckoutDialog } from "./checkout-dialog";
import { ProductDetailDialog } from "./product-detail-dialog";
import { SimulatorPanel } from "./simulator-panel";

/** Pricelist + simulasi harga (dihitung di browser). Data baru dikirim ke server saat pelanggan membuat pesanan. */
export function Pricelist({
  gameId,
  gameName,
  products,
  testimonials,
}: {
  gameId: number;
  gameName: string;
  products: CatalogProduct[];
  /** "Kata mereka": di bawah panel simulasi (desktop) atau di bawah daftar produk (HP). */
  testimonials?: ReactNode;
}) {
  const filter = useCatalogFilter(products);
  const [lines, setLines] = useState<SimLine[]>([]);
  const [detail, setDetail] = useState<CatalogProduct | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const byId = useMemo(() => new Map(products.map((p) => [p.productId, p])), [products]);
  const qtyById = new Map(lines.map((line) => [line.productId, line.qty]));
  const result = simulate(lines, byId);

  const panel = (
    <SimulatorPanel
      gameName={gameName}
      result={result}
      onQtyChange={(product, qty) => setLines((current) => setLineQty(current, product, qty))}
      onRemove={(productId) => setLines((current) => removeLine(current, productId))}
      onClear={() => setLines([])}
      onCheckout={() => {
        setSheetOpen(false);
        setCheckoutOpen(true);
      }}
    />
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <div className="sticky top-0 z-10 -mx-4 mb-4 bg-glass-strong px-4 py-3 backdrop-blur-xl backdrop-saturate-150">
          <CatalogToolbar filter={filter} />
        </div>
        <p className="mb-4 text-sm text-muted-foreground">Klik produk untuk melihat detail dan menambahkannya ke simulasi.</p>
        <CatalogSections
          filter={filter}
          onSelect={setDetail}
          marker={(product) => {
            const qty = qtyById.get(product.productId);
            return qty ? (
              <Badge variant="success">
                Di simulasi · {qty} {unitLabel(product.unit)}
              </Badge>
            ) : null;
          }}
        />
      </div>

      <div className="lg:hidden">{testimonials}</div>

      {/* Desktop: panel di samping, testimoni di bawahnya. Kolom bisa digulir sendiri bila lebih tinggi dari layar. */}
      <aside className="hidden lg:block">
        <div className="sticky top-0 -mx-4 flex max-h-dvh flex-col gap-4 overflow-y-auto px-4 pb-6">
          {panel}
          {testimonials}
        </div>
      </aside>

      {/* Mobile: bar di bawah + panel dalam dialog */}
      <div data-bottom-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-glass-border bg-glass-strong p-3 backdrop-blur-xl backdrop-saturate-150 lg:hidden">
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

      {checkoutOpen ? (
        <CheckoutDialog
          gameId={gameId}
          gameName={gameName}
          result={result}
          onClose={(ordered) => {
            setCheckoutOpen(false);
            if (ordered) setLines([]);
          }}
        />
      ) : null}

      {detail ? (
        <ProductDetailDialog
          key={detail.productId}
          product={detail}
          currentQty={qtyById.get(detail.productId) ?? null}
          onSave={(qty) => setLines((current) => upsertLine(current, detail, qty))}
          onRemove={() => setLines((current) => removeLine(current, detail.productId))}
          onClose={() => setDetail(null)}
        />
      ) : null}
    </div>
  );
}
