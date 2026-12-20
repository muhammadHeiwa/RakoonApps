"use client";

import { UploadIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { RupiahInput } from "@/components/rupiah-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PAYMENT_METHODS } from "@/lib/constants";
import { formatRupiah } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/status";
import { ACCEPTED_PROOF_TYPES, MAX_PROOF_BYTES } from "@/lib/validation/order";
import { recordPaymentAction } from "../actions";

/** Upload bukti bayar penuh. Status Lunas diberikan trigger DB, bukan aplikasi. */
export function PaymentForm({ orderId, totalPrice }: { orderId: number; totalPrice: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (formData: FormData) => {
    const file = formData.get("proof");
    if (!(file instanceof File) || file.size === 0) return setError("Pilih file bukti pembayaran.");
    if (file.size > MAX_PROOF_BYTES) return setError("Ukuran bukti maksimal 10 MB.");
    if (!(ACCEPTED_PROOF_TYPES as readonly string[]).includes(file.type)) {
      return setError("Bukti harus berupa gambar JPG, PNG, atau WebP.");
    }
    setError(null);
    startTransition(async () => {
      const result = await recordPaymentAction(orderId, formData);
      if (result.ok) {
        toast.success(result.message ?? "Pembayaran dicatat.");
        formRef.current?.reset();
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    });
  };

  return (
    <form ref={formRef} action={submit} className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between rounded-control bg-muted px-3 py-2">
        <span className="text-sm text-muted-foreground">Total pesanan (bayar penuh)</span>
        <span className="font-heading text-lg font-extrabold tabular-nums">{formatRupiah(totalPrice)}</span>
      </div>
      <FormField label="Metode" htmlFor="paymentMethod">
        <NativeSelect id="paymentMethod" name="paymentMethod" defaultValue="qris">
          {PAYMENT_METHODS.map((method) => (
            <option key={method} value={method}>
              {PAYMENT_METHOD_LABELS[method]}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label="Tip (opsional)" htmlFor="tip" hint="Di luar total pesanan. Tidak bisa diubah setelah dicatat.">
        <RupiahInput id="tip" name="tip" className="tabular-nums" />
      </FormField>
      <FormField label="Bukti pembayaran" htmlFor="proof" hint="JPG, PNG, atau WebP, maks. 10 MB. Disimpan privat sebagai WebP." error={error ?? undefined}>
        <Input id="proof" name="proof" type="file" accept={ACCEPTED_PROOF_TYPES.join(",")} className="py-1.5" required />
      </FormField>
      <Button type="submit" disabled={pending}>
        <UploadIcon /> {pending ? "Mengunggah..." : "Upload bukti & tandai lunas"}
      </Button>
    </form>
  );
}
