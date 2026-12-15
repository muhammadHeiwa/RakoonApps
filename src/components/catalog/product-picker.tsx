"use client";

import { ChevronsUpDownIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { catalogPriceLabel, type CatalogProduct } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { CatalogSections, CatalogToolbar, useCatalogFilter } from "./catalog-browser";

/**
 * Pemilih produk berbentuk tombol + modal katalog (cari, chip kategori, kartu).
 * Nilai = productId sebagai string ("" bila belum dipilih), cocok untuk react-hook-form.
 */
export function ProductPicker({
  id,
  products,
  value,
  onChange,
  invalid = false,
  marker,
}: {
  id?: string;
  products: CatalogProduct[];
  value: string;
  onChange: (product: CatalogProduct) => void;
  invalid?: boolean;
  /** Penanda tambahan di kartu (mis. "Sudah di paket"), tampil di samping penanda "Dipilih". */
  marker?: (product: CatalogProduct) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const selected = products.find((p) => String(p.productId) === value);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          id={id}
          type="button"
          data-invalid={invalid || undefined}
          disabled={products.length === 0}
          className={cn(
            "flex min-h-9 w-full items-center gap-2 rounded-control border border-input bg-surface px-3 py-1.5 text-left text-sm",
            "outline-none hover:border-primary focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
            "disabled:cursor-not-allowed disabled:opacity-60 data-invalid:border-destructive",
          )}
        >
          {selected ? (
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{selected.productName}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {selected.category.replaceAll(" > ", " › ")} · {catalogPriceLabel(selected)}
              </span>
            </span>
          ) : (
            <span className="flex-1 text-muted-foreground">Pilih produk</span>
          )}
          <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DialogTrigger>
      <DialogContent className="flex h-[85vh] max-w-5xl flex-col gap-0 overflow-hidden p-0">
        {open ? (
          <PickerBody
            products={products}
            selectedId={selected?.productId ?? null}
            marker={marker}
            onSelect={(product) => {
              onChange(product);
              setOpen(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({
  products,
  selectedId,
  onSelect,
  marker,
}: {
  products: CatalogProduct[];
  selectedId: number | null;
  onSelect: (product: CatalogProduct) => void;
  marker?: (product: CatalogProduct) => ReactNode;
}) {
  const filter = useCatalogFilter(products);
  return (
    <>
      <div className="flex flex-col gap-3 border-b border-border p-5 pb-3">
        <DialogHeader>
          <DialogTitle>Pilih produk</DialogTitle>
          <DialogDescription>Klik kartu untuk memilih. Hanya produk aktif yang tampil.</DialogDescription>
        </DialogHeader>
        <CatalogToolbar filter={filter} autoFocus />
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        <CatalogSections
          filter={filter}
          onSelect={onSelect}
          selectedId={selectedId}
          minCardWidth={220}
          marker={(product) => {
            const extra = marker?.(product);
            const isSelected = product.productId === selectedId;
            if (!extra && !isSelected) return null;
            return (
              <span className="flex flex-wrap justify-end gap-1">
                {extra}
                {isSelected ? <Badge variant="success">Dipilih</Badge> : null}
              </span>
            );
          }}
        />
      </div>
    </>
  );
}

