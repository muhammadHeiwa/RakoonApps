"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { PaymentBreakdown } from "@/components/payment-breakdown";
import { RupiahInput } from "@/components/rupiah-input";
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
import { transferTotal } from "@/lib/tip";
import { approvePaymentAction, rejectPaymentAction } from "../actions";

/** Bukti dari pelanggan yang menunggu keputusan admin. */
export function PaymentReview({
  submission,
  totalPrice,
}: {
  submission: { submissionId: number; amount: string; tipAmount: string; submittedAt: string };
  totalPrice: string;
}) {
  const proofUrl = `/api/proofs/submissions/${submission.submissionId}`;
  const mismatch = Number(submission.amount) !== transferTotal(totalPrice, submission.tipAmount);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground">
        Pelanggan mengirim bukti {formatDateTimeLabel(submission.submittedAt)}. Cek uang masuk di DANA Merchant sebelum mengonfirmasi.
      </p>
      <PaymentBreakdown amount={totalPrice} tip={submission.tipAmount} totalLabel="Total diharapkan" />
      {mismatch ? (
        <p className="rounded-control bg-status-warning-bg px-3 py-2 text-status-warning-fg">
          Pelanggan mengisi nominal {formatRupiah(submission.amount)}, berbeda dengan total diharapkan.
        </p>
      ) : null}
      <a href={proofUrl} target="_blank" rel="noopener noreferrer" aria-label="Buka bukti pembayaran ukuran penuh">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={proofUrl} alt="Bukti pembayaran pelanggan" className="max-h-96 w-full rounded-control border border-border object-contain" />
      </a>
      <div className="flex flex-wrap gap-2">
        <ApproveDialog submission={submission} totalPrice={totalPrice} />
        <RejectDialog submissionId={submission.submissionId} />
      </div>
    </div>
  );
}

/** Konfirmasi lunas; tip bisa dikoreksi sesuai uang yang benar-benar masuk. */
function ApproveDialog({
  submission,
  totalPrice,
}: {
  submission: { submissionId: number; tipAmount: string };
  totalPrice: string;
}) {
  const statedTip = Number(submission.tipAmount);
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState(statedTip);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await approvePaymentAction(submission.submissionId, String(tip));
      if (result.ok) {
        toast.success(result.message ?? "Pembayaran dikonfirmasi.");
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
        setTip(statedTip);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <CheckIcon /> Konfirmasi
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Konfirmasi pembayaran?</DialogTitle>
          <DialogDescription>
            Order menjadi Lunas dan tidak bisa dikembalikan ke Menunggu bayar. Samakan total di bawah dengan uang yang masuk di DANA
            Merchant.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField
            label="Tip"
            htmlFor="approve-tip"
            hint={`Dari pelanggan: ${formatRupiah(statedTip)}. Ubah bila uang yang masuk berbeda.`}
            error={error ?? undefined}
          >
            <RupiahInput id="approve-tip" defaultAmount={statedTip} onAmountChange={setTip} className="tabular-nums" />
          </FormField>
          <PaymentBreakdown amount={totalPrice} tip={tip} totalLabel="Total diterima" />
          <p className="rounded-control bg-status-warning-bg px-3 py-2 text-sm text-status-warning-fg">
            Bila uang yang masuk kurang dari {formatRupiah(totalPrice)}, jangan konfirmasi. Tolak buktinya.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Memproses..." : "Konfirmasi lunas"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
