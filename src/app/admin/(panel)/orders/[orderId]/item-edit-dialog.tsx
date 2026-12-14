"use client";

import { PencilIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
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
import { DETAIL_STATUSES } from "@/lib/constants";
import { DETAIL_STATUS_META, type DetailStatus } from "@/lib/status";
import { updateItemAction } from "../actions";

/** Ubah status item dan tanggal mulai (boleh selama order belum selesai/batal). */
export function ItemEditDialog({
  orderDetailId,
  productName,
  detailStatus,
  startDate,
  showStartDate,
}: {
  orderDetailId: number;
  productName: string;
  detailStatus: DetailStatus;
  startDate: string | null;
  showStartDate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<DetailStatus>(detailStatus);
  const [start, setStart] = useState(startDate ?? "");
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await updateItemAction(orderDetailId, { detailStatus: status, startDate: start });
      if (result.ok) {
        toast.success(result.message ?? "Tersimpan.");
        setOpen(false);
      } else {
        toast.error(result.error);
      }
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setStatus(detailStatus);
          setStart(startDate ?? "");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${productName}`}>
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah item</DialogTitle>
          <DialogDescription>{productName}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Status item" htmlFor={`status-${orderDetailId}`}>
            <NativeSelect id={`status-${orderDetailId}`} value={status} onChange={(e) => setStatus(e.target.value as DetailStatus)}>
              {DETAIL_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {DETAIL_STATUS_META[value].label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {showStartDate ? (
            <FormField label="Tanggal mulai" htmlFor={`start-${orderDetailId}`} hint="Tanggal selesai produk per hari dihitung otomatis.">
              <Input id={`start-${orderDetailId}`} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </FormField>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
