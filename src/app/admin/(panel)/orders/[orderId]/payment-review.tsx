"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import { approvePaymentAction, rejectPaymentAction } from "../actions";

/** Bukti dari pelanggan yang menunggu keputusan admin. */
export function PaymentReview({
  submission,
  totalPrice,
}: {
  submission: { submissionId: number; amount: string; submittedAt: string };
  totalPrice: string;
}) {
  const proofUrl = `/api/proofs/submissions/${submission.submissionId}`;
  const mismatch = Number(submission.amount) !== Number(totalPrice);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground">
        Pelanggan mengirim bukti {formatDateTimeLabel(submission.submittedAt)}. Cek uang masuk di DANA Merchant sebelum mengonfirmasi.
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
        <dt className="text-muted-foreground">Total order</dt>
        <dd className="font-semibold tabular-nums">{formatRupiah(totalPrice)}</dd>
        <dt className="text-muted-foreground">Diisi pelanggan</dt>
        <dd className="font-semibold tabular-nums">{formatRupiah(submission.amount)}</dd>
      </dl>
      {mismatch ? (
        <p className="rounded-control bg-status-warning-bg px-3 py-2 text-status-warning-fg">
          Nominal dari pelanggan berbeda dengan total order.
        </p>
      ) : null}
      <a href={proofUrl} target="_blank" rel="noopener noreferrer" aria-label="Buka bukti pembayaran ukuran penuh">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={proofUrl} alt="Bukti pembayaran pelanggan" className="max-h-96 w-full rounded-control border border-border object-contain" />
      </a>
      <div className="flex flex-wrap gap-2">
        <ConfirmDialog
          title="Konfirmasi pembayaran?"
          description={`Order menjadi Lunas dengan nominal ${formatRupiah(totalPrice)} dan tidak bisa dikembalikan ke Menunggu bayar.`}
          confirmLabel="Konfirmasi lunas"
          onConfirm={approvePaymentAction.bind(null, submission.submissionId)}
          trigger={
            <Button>
              <CheckIcon /> Konfirmasi
            </Button>
          }
        />
        <RejectDialog submissionId={submission.submissionId} />
      </div>
    </div>
  );
}

function RejectDialog({ submissionId }: { submissionId: number }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    startTransition(async () => {
      const result = await rejectPaymentAction(submissionId, reason);
      if (result.ok) {
        toast.success(result.message ?? "Bukti ditolak.");
        setOpen(false);
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <XIcon /> Tolak
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tolak bukti pembayaran</DialogTitle>
          <DialogDescription>Alasan ini tampil ke pelanggan di Cek pesanan. Pelanggan bisa mengirim bukti baru.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Alasan" htmlFor="reject-reason" error={error ?? undefined}>
            <Textarea id="reject-reason" name="reason" maxLength={255} rows={3} placeholder="Mis. nominal kurang Rp5.000, atau bukti buram" />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Menyimpan..." : "Tolak bukti"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
