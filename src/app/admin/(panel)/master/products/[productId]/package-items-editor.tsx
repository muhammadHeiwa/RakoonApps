"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductPicker } from "@/components/catalog/product-picker";
import type { CatalogProduct } from "@/lib/catalog";
import { formatRupiah } from "@/lib/format";
import { handleActionResult } from "@/lib/form-result";
import { packageItemSchema, type PackageItemInput } from "@/lib/validation/master";
import { removePackageItemAction, upsertPackageItemAction } from "../actions";

export type PackageItemRow = {
  itemProductId: number;
  qty: number;
  productName: string;
  unit: "item" | "day";
  price: string | null;
  isManualPrice: number;
  isActive: number;
  patchVersion: string | null;
};

type Props = {
  packageId: number;
  packagePrice: string | null;
  items: PackageItemRow[];
  /** Produk aktif yang bisa dijadikan isi (produk nonaktif disembunyikan). */
  candidates: CatalogProduct[];
};

export function PackageItemsEditor({ packageId, packagePrice, items, candidates }: Props) {
  const form = useForm({
    resolver: zodResolver(packageItemSchema),
    defaultValues: { itemProductId: "", qty: "1" } as PackageItemInput,
  });
  const { errors, isSubmitting } = form.formState;
  const selectedId = useWatch({ control: form.control, name: "itemProductId" });
  const qtyById = new Map(items.map((item) => [item.itemProductId, item.qty]));
  const selected = candidates.find((c) => String(c.productId) === String(selectedId));

  const onSubmit = form.handleSubmit(async () => {
    const result = await upsertPackageItemAction(packageId, form.getValues());
    if (handleActionResult(form, result)) form.reset({ itemProductId: "", qty: "1" });
  });

  const itemsTotal = items.reduce(
    (sum, item) => (item.isManualPrice || item.price === null ? sum : sum + Number(item.price) * item.qty),
    0,
  );
  const hasManualItem = items.some((item) => item.isManualPrice);
  const unitLabel = (unit: "item" | "day") => (unit === "day" ? "hari" : "item");

  return (
    <div className="flex flex-col gap-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Isi paket</TableHead>
            <TableHead>Patch</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Harga satuan</TableHead>
            <TableHead className="text-right">Subtotal</TableHead>
            <TableHead>
              <span className="sr-only">Aksi</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                Paket belum berisi produk.
              </TableCell>
            </TableRow>
          ) : null}
          {items.map((item) => (
            <TableRow key={item.itemProductId}>
              <TableCell>
                {item.productName}
                {item.isActive ? null : (
                  <Badge variant="neutral" className="ml-2">
                    Nonaktif
                  </Badge>
                )}
              </TableCell>
              <TableCell>{item.patchVersion ?? <span className="text-muted-foreground">-</span>}</TableCell>
              <TableCell className="text-right tabular-nums">
                {item.qty} {unitLabel(item.unit)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {item.isManualPrice ? <Badge variant="warning">Manual</Badge> : formatRupiah(item.price)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {item.isManualPrice || item.price === null ? "-" : formatRupiah(Number(item.price) * item.qty)}
              </TableCell>
              <TableCell className="text-right">
                <ConfirmDialog
                  destructive
                  title="Hapus dari paket?"
                  description={`${item.productName} dikeluarkan dari paket ini.`}
                  confirmLabel="Hapus"
                  onConfirm={() => removePackageItemAction(packageId, item.itemProductId)}
                  trigger={
                    <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Hapus ${item.productName}`}>
                      <Trash2Icon />
                    </Button>
                  }
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 px-3 text-sm">
        <span className="text-muted-foreground">
          Jumlah harga satuan isi{hasManualItem ? " (tanpa item harga manual)" : ""}:{" "}
          <b className="text-foreground tabular-nums">{formatRupiah(itemsTotal)}</b>
        </span>
        <span className="text-muted-foreground">
          Harga paket: <b className="text-foreground tabular-nums">{formatRupiah(packagePrice)}</b>
        </span>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid items-end gap-3 rounded-control border border-border p-3 sm:grid-cols-[minmax(0,1fr)_120px_auto]"
        noValidate
      >
        <FormField label="Produk" htmlFor="itemProductId" error={errors.itemProductId?.message}>
          <ProductPicker
            id="itemProductId"
            products={candidates}
            value={String(selectedId ?? "")}
            invalid={!!errors.itemProductId}
            marker={(product) => {
              const qty = qtyById.get(product.productId);
              return qty ? (
                <Badge variant="info">
                  Di paket · {qty} {unitLabel(product.unit)}
                </Badge>
              ) : null;
            }}
            onChange={(product) => {
              form.setValue("itemProductId", String(product.productId), { shouldValidate: true });
              // Produk yang sudah ada di paket: tampilkan qty-nya agar langsung bisa diubah.
              form.setValue("qty", String(qtyById.get(product.productId) ?? 1));
            }}
          />
        </FormField>
        <FormField label={selected ? `Qty (${unitLabel(selected.unit)})` : "Qty"} htmlFor="qty" error={errors.qty?.message}>
          <Input id="qty" type="number" min={1} inputMode="numeric" aria-invalid={!!errors.qty} {...form.register("qty")} />
        </FormField>
        <Button type="submit" variant="outline-primary" disabled={isSubmitting}>
          <PlusIcon /> Tambah / ubah qty
        </Button>
      </form>
      <p className="text-[13px] text-muted-foreground">
        Pilihan hanya menampilkan produk aktif. Memilih produk yang sudah ada di paket akan mengubah qty-nya. Untuk produk per hari, qty = jumlah hari.
      </p>
    </div>
  );
}
