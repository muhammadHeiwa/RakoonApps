"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormField } from "@/components/form-field";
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
import { Input } from "@/components/ui/input";
import { formatRupiah } from "@/lib/format";
import { handleActionResult } from "@/lib/form-result";
import { addOrderItemSchema, type AddOrderItemInput } from "@/lib/validation/order";
import { addItemAction } from "../actions";
import { ProductPicker } from "@/components/catalog/product-picker";
import { needsStartDate, startDateHint } from "@/lib/catalog";
import { estimateSubtotal, unitLabel, type ProductOption } from "../product-select";

type Props = {
  orderId: number;
  orderAccountId: number;
  accountLabel: string;
  products: ProductOption[];
};

export function AddItemDialog({ orderId, orderAccountId, accountLabel, products }: Props) {
  const [open, setOpen] = useState(false);
  const defaults: AddOrderItemInput = {
    orderAccountId: String(orderAccountId),
    productId: "",
    qty: "1",
    unitPrice: "",
    startDate: "",
  };
  const form = useForm({ resolver: zodResolver(addOrderItemSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;
  const [productId, qty, unitPrice] = useWatch({ control: form.control, name: ["productId", "qty", "unitPrice"] });
  const product = products.find((p) => p.productId === Number(productId));
  const subtotal = estimateSubtotal(product, String(qty), unitPrice);

  const onProductChange = (value: string) => {
    const selected = products.find((p) => p.productId === Number(value));
    if (!selected) return;
    form.setValue("qty", selected.serviceType === "package" ? "1" : String(selected.minQty));
    form.setValue("unitPrice", "");
  };

  const onSubmit = form.handleSubmit(async () => {
    if (handleActionResult(form, await addItemAction(orderId, form.getValues()))) setOpen(false);
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline-primary" size="sm">
          <PlusIcon /> Item
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah item</DialogTitle>
          <DialogDescription>Untuk akun: {accountLabel}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormField
            label="Produk"
            htmlFor="add-product"
            error={errors.productId?.message}
            hint={product ? `Min. ${product.minQty} ${unitLabel(product.unit)}` : undefined}
          >
            <ProductPicker
              id="add-product"
              products={products}
              value={String(productId ?? "")}
              invalid={!!errors.productId}
              onChange={(selected) => {
                form.setValue("productId", String(selected.productId), { shouldDirty: true, shouldValidate: true });
                onProductChange(String(selected.productId));
              }}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={product ? `Qty (${unitLabel(product.unit)})` : "Qty"} htmlFor="add-qty" error={errors.qty?.message}>
              <Input id="add-qty" type="number" min={1} inputMode="numeric" readOnly={product?.serviceType === "package"} {...form.register("qty")} />
            </FormField>
            {product?.isManualPrice ? (
              <FormField label="Harga manual (Rp)" htmlFor="add-price" error={errors.unitPrice?.message}>
                <Input id="add-price" inputMode="decimal" {...form.register("unitPrice")} />
              </FormField>
            ) : null}
            {product && needsStartDate(product) ? (
              <FormField label="Tanggal mulai (opsional)" htmlFor="add-start" error={errors.startDate?.message} hint={startDateHint(product)}>
                <Input id="add-start" type="date" {...form.register("startDate")} />
              </FormField>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Subtotal: <b className="text-foreground">{subtotal !== null ? formatRupiah(subtotal) : "-"}</b>
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan..." : "Tambah"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
