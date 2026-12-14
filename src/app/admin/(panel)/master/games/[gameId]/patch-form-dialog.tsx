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
import { handleActionResult } from "@/lib/form-result";
import { patchSchema, type PatchInput } from "@/lib/validation/master";
import { createPatchAction, updatePatchAction } from "../actions";

type Props = {
  trigger: React.ReactNode;
  gameId: number;
  /** Diisi saat mengubah patch. */
  patch?: { patchId: number; version: string; startDate: string; endDate: string | null };
};

export function PatchFormDialog({ trigger, gameId, patch }: Props) {
  const [open, setOpen] = useState(false);
  const defaults: PatchInput = {
    version: patch?.version ?? "",
    startDate: patch?.startDate ?? "",
    endDate: patch?.endDate ?? "",
  };
  const form = useForm({ resolver: zodResolver(patchSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    const result = patch ? await updatePatchAction(patch.patchId, values) : await createPatchAction(gameId, values);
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
          <DialogTitle>{patch ? `Ubah patch ${patch.version}` : "Tambah patch"}</DialogTitle>
          <DialogDescription>
            {patch
              ? "Mengubah data patch tidak mengubah produk."
              : "Jika game belum punya patch aktif, patch ini langsung aktif. Untuk berganti patch, pakai Rolling patch."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormField label="Versi" htmlFor="version" error={errors.version?.message}>
            <Input id="version" placeholder="4.9" maxLength={10} aria-invalid={!!errors.version} {...form.register("version")} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tanggal mulai" htmlFor="startDate" error={errors.startDate?.message}>
              <Input id="startDate" type="date" aria-invalid={!!errors.startDate} {...form.register("startDate")} />
            </FormField>
            <FormField label="Tanggal selesai (opsional)" htmlFor="endDate" error={errors.endDate?.message}>
              <Input id="endDate" type="date" aria-invalid={!!errors.endDate} {...form.register("endDate")} />
            </FormField>
          </div>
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
