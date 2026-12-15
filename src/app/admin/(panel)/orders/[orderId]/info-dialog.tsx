"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { handleActionResult } from "@/lib/form-result";
import { orderInfoSchema, type OrderInfoInput } from "@/lib/validation/order";
import { updateOrderInfoAction } from "../actions";

/** "2026-12-31 22:00:00" -> "2026-12-31T22:00" untuk input datetime-local. */
const toDateTimeLocal = (value: string | null) => (value ? value.slice(0, 16).replace(" ", "T") : "");

export function InfoDialog({
  orderId,
  estimatedCompletion,
  notes,
  discordUserId,
  discordUsername,
  discordLocked,
}: {
  orderId: number;
  estimatedCompletion: string | null;
  notes: string | null;
  discordUserId: string | null;
  discordUsername: string | null;
  /** Ada tiket terbuka: User ID tidak boleh diganti (izin channel milik akun lama). */
  discordLocked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const defaults: OrderInfoInput = {
    discordUserId: discordUserId ?? "",
    discordUsername: discordUsername ?? "",
    estimatedCompletion: toDateTimeLocal(estimatedCompletion),
    notes: notes ?? "",
  };
  const form = useForm({ resolver: zodResolver(orderInfoSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    if (handleActionResult(form, await updateOrderInfoAction(orderId, form.getValues()))) setOpen(false);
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
        <Button variant="ghost" size="sm">
          <PencilIcon /> Ubah
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Estimasi, catatan & Discord</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Discord User ID"
              htmlFor="info-discord-id"
              error={errors.discordUserId?.message}
              hint={discordLocked ? "Terkunci selama ada tiket terbuka." : "17–20 digit. Wajib untuk membuat tiket."}
            >
              <Input
                id="info-discord-id"
                inputMode="numeric"
                maxLength={20}
                readOnly={discordLocked}
                aria-invalid={!!errors.discordUserId}
                {...form.register("discordUserId")}
              />
            </FormField>
            <FormField label="Username Discord" htmlFor="info-discord-username" error={errors.discordUsername?.message}>
              <Input id="info-discord-username" maxLength={50} {...form.register("discordUsername")} />
            </FormField>
          </div>
          <FormField label="Estimasi selesai" htmlFor="info-estimate" error={errors.estimatedCompletion?.message}>
            <Input id="info-estimate" type="datetime-local" {...form.register("estimatedCompletion")} />
          </FormField>
          <FormField label="Catatan" htmlFor="info-notes" error={errors.notes?.message}>
            <Textarea id="info-notes" rows={4} maxLength={2000} {...form.register("notes")} />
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
