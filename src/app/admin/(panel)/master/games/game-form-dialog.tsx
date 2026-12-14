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
import { gameSchema, type GameInput } from "@/lib/validation/master";
import { createGameAction, updateGameAction } from "./actions";

type Props = {
  trigger: React.ReactNode;
  /** Diisi saat mengubah game. */
  game?: { gameId: number; gameCode: string; gameName: string };
};

export function GameFormDialog({ trigger, game }: Props) {
  const [open, setOpen] = useState(false);
  const form = useForm<GameInput>({
    resolver: zodResolver(gameSchema),
    defaultValues: { gameCode: game?.gameCode ?? "", gameName: game?.gameName ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    const result = game ? await updateGameAction(game.gameId, values) : await createGameAction(values);
    if (handleActionResult(form, result)) {
      setOpen(false);
      if (!game) form.reset();
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset({ gameCode: game?.gameCode ?? "", gameName: game?.gameName ?? "" });
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{game ? "Ubah game" : "Tambah game"}</DialogTitle>
          <DialogDescription>Kode game pendek dan unik, mis. HSR, GI, ZZZ.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormField label="Kode game" htmlFor="gameCode" error={errors.gameCode?.message}>
            <Input id="gameCode" maxLength={10} className="uppercase" aria-invalid={!!errors.gameCode} {...form.register("gameCode")} />
          </FormField>
          <FormField label="Nama game" htmlFor="gameName" error={errors.gameName?.message}>
            <Input id="gameName" maxLength={100} aria-invalid={!!errors.gameName} {...form.register("gameName")} />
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
