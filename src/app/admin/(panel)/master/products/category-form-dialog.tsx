"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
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
import { NativeSelect } from "@/components/ui/native-select";
import { handleActionResult } from "@/lib/form-result";
import { categorySchema, type CategoryInput } from "@/lib/validation/master";
import type { CategoryNode, CategoryRow } from "@/lib/category-tree";
import { createCategoryAction, updateCategoryAction } from "./actions";

type Props = {
  trigger: React.ReactNode;
  gameId: number;
  /** Semua kategori game (urutan tampil) untuk pilihan induk. */
  options: CategoryNode<CategoryRow>[];
  /** Diisi saat mengubah kategori. */
  category?: { categoryId: number; categoryName: string; parentId: number | null };
  /** Induk awal saat menambah sub-kategori. */
  defaultParentId?: number | null;
  /** Id yang tidak boleh dipilih sebagai induk (diri sendiri + keturunan). */
  excludeIds?: Set<number>;
};

export function CategoryFormDialog({ trigger, gameId, options, category, defaultParentId = null, excludeIds }: Props) {
  const [open, setOpen] = useState(false);
  const defaults: CategoryInput = {
    categoryName: category?.categoryName ?? "",
    parentId: String(category?.parentId ?? defaultParentId ?? ""),
  };
  const form = useForm({ resolver: zodResolver(categorySchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    const result = category
      ? await updateCategoryAction(category.categoryId, values)
      : await createCategoryAction(gameId, values);
    if (handleActionResult(form, result)) setOpen(false);
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Ubah kategori" : "Tambah kategori"}</DialogTitle>
          <DialogDescription>Kategori boleh bertingkat tanpa batas, mis. Exploring &gt; Planet A.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormField label="Nama kategori" htmlFor="categoryName" error={errors.categoryName?.message}>
            <Input id="categoryName" maxLength={100} aria-invalid={!!errors.categoryName} {...form.register("categoryName")} />
          </FormField>
          <FormField label="Induk" htmlFor="parentId" error={errors.parentId?.message}>
            <NativeSelect id="parentId" {...form.register("parentId")}>
              <option value="">(Kategori utama)</option>
              {options
                .filter((option) => !excludeIds?.has(option.categoryId))
                .map((option) => (
                  <option key={option.categoryId} value={option.categoryId}>
                    {"  ".repeat(option.depth)}
                    {option.categoryName}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
