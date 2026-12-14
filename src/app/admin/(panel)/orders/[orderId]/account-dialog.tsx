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
import { GAME_SERVERS } from "@/lib/status";
import { accountSchema, type AccountInput } from "@/lib/validation/order";
import { addAccountAction, updateAccountAction } from "../actions";

type Props = {
  orderId: number;
  trigger: React.ReactNode;
  account?: { orderAccountId: number; accountLabel: string; gameUid: string | null; gameServer: string | null };
};

export function AccountDialog({ orderId, trigger, account }: Props) {
  const [open, setOpen] = useState(false);
  const defaults: AccountInput = {
    accountLabel: account?.accountLabel ?? "",
    gameUid: account?.gameUid ?? "",
    gameServer: account?.gameServer ?? "",
  };
  const form = useForm({ resolver: zodResolver(accountSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    const result = account
      ? await updateAccountAction(orderId, account.orderAccountId, values)
      : await addAccountAction(orderId, values);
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
          <DialogTitle>{account ? "Ubah akun" : "Tambah akun"}</DialogTitle>
          <DialogDescription>Kredensial login tidak dicatat; diberikan pelanggan lewat tiket Discord.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormField label="Label akun" htmlFor="account-label" error={errors.accountLabel?.message}>
            <Input id="account-label" maxLength={50} {...form.register("accountLabel")} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="UID (opsional)" htmlFor="account-uid" error={errors.gameUid?.message}>
              <Input id="account-uid" maxLength={20} inputMode="numeric" {...form.register("gameUid")} />
            </FormField>
            <FormField label="Server (opsional)" htmlFor="account-server" error={errors.gameServer?.message}>
              <Input id="account-server" maxLength={20} list="account-servers" {...form.register("gameServer")} />
              <datalist id="account-servers">
                {GAME_SERVERS.map((server) => (
                  <option key={server} value={server} />
                ))}
              </datalist>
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
