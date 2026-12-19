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
import { GAME_UID_INPUT_MAX } from "@/lib/game-uid";
import { customerUidSchema } from "@/lib/validation/order";
import { updateCustomerUidAction } from "./actions";

type Props = {
  trigger: React.ReactNode;
  customer: { customerId: number; customerName: string; gameUid: string | null };
};

export function CustomerUidDialog({ trigger, customer }: Props) {
  const [open, setOpen] = useState(false);
  const defaults = { gameUid: customer.gameUid ?? "" };
  const form = useForm({ resolver: zodResolver(customerUidSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    const result = await updateCustomerUidAction(customer.customerId, form.getValues());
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
          <DialogTitle>UID game {customer.customerName}</DialogTitle>
          <DialogDescription>Pelanggan memakai UID ini untuk cek pesanan, termasuk pesanan lamanya.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormField label="UID game utama" htmlFor="customer-uid" error={errors.gameUid?.message}>
            <Input
              id="customer-uid"
              inputMode="numeric"
              autoComplete="off"
              maxLength={GAME_UID_INPUT_MAX}
              aria-invalid={!!errors.gameUid}
              {...form.register("gameUid")}
            />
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
