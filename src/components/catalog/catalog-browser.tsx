"use client";

import { PackageIcon, SearchIcon, XIcon } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { ProductImage } from "./product-image";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  catalogPriceLabel,
  groupCatalog,
  searchCatalog,
  SERVICE_TYPE_BADGE,
  topCategoriesOf,
  unitLabel,
  type CatalogProduct,
} from "@/lib/catalog";
import { cn } from "@/lib/utils";

/**
 * Penjelajah katalog produk: pencarian + chip kategori + daftar per kategori dalam bentuk kartu.
 * Dipakai pricelist publik dan pemilih produk input order admin.
 */

export function useCatalogFilter(products: CatalogProduct[]) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => topCategoriesOf(products), [products]);
  const sections = useMemo(() => {
    const filtered = searchCatalog(products, query).filter((p) => !category || p.topCategory === category);
    return groupCatalog(filtered);
  }, [products, query, category]);
  return { query, setQuery, category, setCategory, categories, sections };
}
export type CatalogFilter = ReturnType<typeof useCatalogFilter>;

/** Kolom cari + chip kategori teratas (bisa digeser horizontal di layar kecil). */
export function CatalogToolbar({ filter, autoFocus = false }: { filter: CatalogFilter; autoFocus?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={filter.query}
          onChange={(e) => filter.setQuery(e.target.value)}
          placeholder="Cari produk, kategori, atau isi paket"
          aria-label="Cari produk"
          autoFocus={autoFocus}
          className="h-11 pr-10 pl-9"
        />
        {filter.query ? (
          <button
            type="button"
            onClick={() => filter.setQuery("")}
            className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-control text-muted-foreground hover:bg-muted"
            aria-label="Hapus pencarian"
          >
            <XIcon className="size-4" />
          </button>
        ) : null}
      </div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter kategori">
        {[null, ...filter.categories].map((value) => (
          <button
            key={value ?? "all"}
            type="button"
            aria-pressed={value === filter.category}
            onClick={() => filter.setCategory(value)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-pill border px-4 text-sm font-medium whitespace-nowrap",
              value === filter.category ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface hover:bg-muted",
            )}
          >
            {value ?? "Semua"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Daftar section per kategori teratas, dikelompokkan lagi per subkategori. */
export function CatalogSections({
  filter,
  onSelect,
  selectedId,
  marker,
  minCardWidth = 240,
}: {
  filter: CatalogFilter;
  onSelect: (product: CatalogProduct) => void;
  selectedId?: number | null;
  /** Penanda kecil di kartu, mis. "Di simulasi". */
  marker?: (product: CatalogProduct) => ReactNode;
  minCardWidth?: number;
}) {
  const idPrefix = useId();
  if (filter.sections.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        Tidak ada produk yang cocok{filter.query ? ` dengan "${filter.query}"` : ""}.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {filter.sections.map((section, index) => (
        <section key={section.topCategory} aria-labelledby={`${idPrefix}-${index}`} className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <h2 id={`${idPrefix}-${index}`} className="font-heading text-lg font-bold">
              {section.topCategory}
            </h2>
            <span className="h-px flex-1 bg-border" aria-hidden />
          </div>
          {section.groups.map((group) => (
            <div key={group.subCategory || "_"} className="flex flex-col gap-2">
              {group.subCategory ? (
                <h3 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{group.subCategory}</h3>
              ) : null}
              <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${minCardWidth}px, 1fr))` }}>
                {group.products.map((product) => (
                  <CatalogCard
                    key={product.productId}
                    product={product}
                    selected={product.productId === selectedId}
                    marker={marker?.(product)}
                    onClick={() => onSelect(product)}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/** Kartu produk (seluruh kartu adalah tombol). */
export function CatalogCard({
  product,
  selected = false,
  marker,
  onClick,
}: {
  product: CatalogProduct;
  selected?: boolean;
  marker?: ReactNode;
  onClick: () => void;
}) {
  const manual = product.isManualPrice || product.price === null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "group flex h-full flex-col gap-3 rounded-card border bg-glass p-4 text-left shadow-glass transition-colors",
        "hover:border-primary focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
        selected ? "border-primary bg-primary-soft" : "border-border",
      )}
    >
      {product.imageUrl ? (
        <ProductImage src={product.imageUrl} alt={product.productName} className="aspect-video w-full rounded-control" />
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={product.serviceType === "package" ? "info" : "neutral"}>{SERVICE_TYPE_BADGE[product.serviceType]}</Badge>
        {product.patch ? <Badge variant="outline">Patch {product.patch}</Badge> : null}
        {marker ? <span className="ml-auto">{marker}</span> : null}
      </div>

      <p className="font-heading text-base leading-snug font-bold group-hover:text-primary">{product.productName}</p>

      {product.description ? <p className="line-clamp-2 text-sm text-muted-foreground">{product.description}</p> : null}

      {product.packageItems.length > 0 ? (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <PackageIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {product.packageItems
              .slice(0, 3)
              .map((item) => (item.unit === "day" || item.qty > 1 ? `${item.productName} (${item.qty} ${unitLabel(item.unit)})` : item.productName))
              .join(", ")}
            {product.packageItems.length > 3 ? `, +${product.packageItems.length - 3} lainnya` : ""}
          </span>
        </p>
      ) : null}

      <div className="mt-auto flex items-end justify-between gap-2 border-t border-border pt-3">
        <p className={cn("font-heading tabular-nums", manual ? "text-sm font-bold" : "text-lg font-extrabold")}>
          {catalogPriceLabel(product)}
        </p>
        {product.minQty > 1 ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            Min. {product.minQty} {unitLabel(product.unit)}
          </span>
        ) : null}
      </div>
    </button>
  );
}
