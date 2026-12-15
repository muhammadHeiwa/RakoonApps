"use client";

import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, GripVerticalIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ActiveBadge } from "@/components/active-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { reorderProductsAction } from "./actions";

export type OrderableProduct = { productId: number; productName: string; isActive: number };

/** Pindahkan elemen dari indeks `from` ke indeks `to`. */
function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/**
 * Atur urutan tampil produk di satu kategori (pricelist & pemilih produk).
 * Drag & drop memakai HTML5 bawaan browser (mouse); tombol panah untuk keyboard/layar sentuh.
 */
export function ProductOrderDialog({
  categoryId,
  categoryName,
  products,
}: {
  categoryId: number;
  categoryName: string;
  /** Produk yang berada langsung di kategori ini, sudah urut sesuai sort_order. */
  products: OrderableProduct[];
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(products);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [pending, startSaving] = useTransition();

  const changed = items.some((item, index) => item.productId !== products[index]?.productId);

  const save = () =>
    startSaving(async () => {
      const result = await reorderProductsAction({ categoryId, productIds: items.map((item) => item.productId) });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Urutan produk disimpan.");
      setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setItems(products);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" disabled={products.length < 2}>
          <ArrowUpDownIcon /> Atur urutan
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col">
        <DialogHeader>
          <DialogTitle>Urutan produk: {categoryName}</DialogTitle>
          <DialogDescription>
            Seret produk atau pakai tombol panah. Urutan ini dipakai di pricelist dan pemilih produk saat input order.
            Produk di subkategori diatur dari subkategorinya.
          </DialogDescription>
        </DialogHeader>

        <ol className="-mx-1 flex-1 overflow-y-auto px-1" aria-label={`Urutan produk ${categoryName}`}>
          {items.map((item, index) => (
            <li
              key={item.productId}
              draggable
              onDragStart={(event) => {
                setDragIndex(index);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(item.productId)); // wajib di Firefox
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (dragIndex === null || dragIndex === index) return;
                setItems((current) => move(current, dragIndex, index));
                setDragIndex(index);
              }}
              onDrop={(event) => event.preventDefault()}
              onDragEnd={() => setDragIndex(null)}
              className={cn(
                "mb-1.5 flex cursor-grab items-center gap-2 rounded-control border border-border bg-surface px-2 py-1.5 text-sm active:cursor-grabbing",
                dragIndex === index && "border-primary bg-primary-soft",
                !item.isActive && "text-muted-foreground",
              )}
            >
              <GripVerticalIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{index + 1}.</span>
              <span className="min-w-0 flex-1 truncate font-medium">{item.productName}</span>
              {!item.isActive ? <ActiveBadge active={false} /> : null}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index === 0}
                onClick={() => setItems((current) => move(current, index, index - 1))}
                aria-label={`Naikkan ${item.productName}`}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index === items.length - 1}
                onClick={() => setItems((current) => move(current, index, index + 1))}
                aria-label={`Turunkan ${item.productName}`}
              >
                <ArrowDownIcon />
              </Button>
            </li>
          ))}
        </ol>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button type="button" onClick={save} disabled={!changed || pending}>
            {pending ? "Menyimpan..." : "Simpan urutan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
