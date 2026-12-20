"use client";

import { ClockIcon, CopyIcon, DownloadIcon, UploadIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PaymentBreakdown } from "@/components/payment-breakdown";
import { RupiahInput } from "@/components/rupiah-input";
import { formatRupiah } from "@/lib/format";
import { PAYMENT_QR_SRC, SELF_ORDER_PAY_HOURS, type PublicPaymentState } from "@/lib/self-order";
import { ADMIN_CONTACT } from "@/lib/site-links";
import { TIP_RULE, transferTotal } from "@/lib/tip";
import { ACCEPTED_PROOF_TYPES, MAX_PROOF_BYTES } from "@/lib/validation/order";
import { submitPaymentProofAction } from "./order-actions";
import { TipPicker } from "./tip-picker";

/** Pilih tip (opsional), bayar lewat QR statis DANA, lalu kirim bukti. Dipakai setelah self order dan di Cek pesanan. */
export function PaymentPanel({
  orderCode,
  gameUid,
  totalPrice,
  payment,
  autoCancel,
}: {
  orderCode: string;
  gameUid: string;
  totalPrice: string;
  payment: PublicPaymentState;
  /** Self order: dibatalkan otomatis bila tidak dibayar. */
  autoCancel: boolean;
}) {
  const [sent, setSent] = useState(false);
  /** null = "Nominal lain" belum diisi dengan benar. */
  const [tip, setTip] = useState<number | null>(0);
  const [amount, setAmount] = useState(0);
  const transfer = tip === null ? null : transferTotal(totalPrice, tip);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (sent || payment.status === "review") {
    return (
      <p className="flex items-start gap-2 rounded-control bg-status-info-bg px-3 py-3 text-sm text-status-info-fg" role="status">
        <ClockIcon className="mt-0.5 size-4 shrink-0" />
        Bukti pembayaran sudah diterima dan sedang diperiksa admin. Pesanan dikerjakan setelah dikonfirmasi. Pantau statusnya di Cek pesanan.
      </p>
    );
  }

  const copyTotal = async () => {
    if (transfer === null) return;
    try {
      await navigator.clipboard.writeText(String(transfer));
      toast.success("Nominal disalin.");
    } catch {
      toast.error("Gagal menyalin nominal.");
    }
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (tip === null || transfer === null) return setError(TIP_RULE);
    if (amount !== transfer) {
      return setError(
        `Nominal yang dibayar harus ${formatRupiah(transfer)}. Bila uang yang ditransfer berbeda, hubungi admin di Discord.`,
      );
    }
    const file = formData.get("proof");
    if (!(file instanceof File) || file.size === 0) return setError("Pilih file bukti pembayaran.");
    if (file.size > MAX_PROOF_BYTES) return setError("Ukuran bukti maksimal 10 MB.");
    if (!(ACCEPTED_PROOF_TYPES as readonly string[]).includes(file.type)) {
      return setError("Bukti harus berupa gambar JPG, PNG, atau WebP.");
    }
    formData.set("orderCode", orderCode);
    formData.set("gameUid", gameUid);
    formData.set("tip", String(tip));
    setError(null);
    startTransition(async () => {
      const result = await submitPaymentProofAction(formData);
      if (result.ok) {
        setSent(true);
        toast.success(result.message ?? "Bukti terkirim.");
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Pembayaran">
      {payment.status === "rejected" ? (
        <p className="rounded-control bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg" role="alert">
          Bukti sebelumnya ditolak{payment.reason ? `: ${payment.reason}` : "."} Silakan kirim bukti yang benar.
        </p>
      ) : null}

      <TipPicker onChange={setTip} />

      <div className="flex flex-col gap-3 rounded-control bg-muted px-3 py-3">
        <PaymentBreakdown amount={totalPrice} tip={tip} totalLabel={null} />
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <div aria-live="polite">
            <p className="text-xs text-muted-foreground">Total yang harus ditransfer</p>
            <p className="font-heading text-2xl font-extrabold tabular-nums">{transfer === null ? "-" : formatRupiah(transfer)}</p>
          </div>
          <Button type="button" variant="outline" size="lg" onClick={copyTotal} disabled={transfer === null}>
            <CopyIcon /> Salin
          </Button>
        </div>
      </div>

      <PaymentQr />

      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Scan QR dengan DANA, e-wallet lain, atau mobile banking.</li>
        <li>
          Ketik nominalnya tepat <b className="text-foreground">{transfer === null ? "-" : formatRupiah(transfer)}</b>.
        </li>
        <li>Simpan bukti berhasilnya, lalu kirim di bawah ini.</li>
      </ol>
      {autoCancel ? (
        <p className="text-sm text-muted-foreground">
          Pesanan batal otomatis bila bukti tidak dikirim dalam {SELF_ORDER_PAY_HOURS} jam.
        </p>
      ) : null}

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <FormField label="Nominal yang dibayar" htmlFor="amount">
          <RupiahInput id="amount" name="amount" onAmountChange={setAmount} className="h-11 tabular-nums" required />
        </FormField>
        <FormField label="Bukti pembayaran" htmlFor="proof" hint="JPG, PNG, atau WebP, maks. 10 MB.">
          <Input id="proof" name="proof" type="file" accept={ACCEPTED_PROOF_TYPES.join(",")} className="h-11 py-2" required />
        </FormField>
        {error ? (
          <p className="rounded-control bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={pending}>
          <UploadIcon /> {pending ? "Mengirim..." : "Kirim bukti pembayaran"}
        </Button>
      </form>
    </section>
  );
}

function PaymentQr() {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <p className="rounded-control bg-status-warning-bg px-3 py-3 text-sm text-status-warning-fg">
        QR pembayaran tidak bisa ditampilkan. Minta QR ke{" "}
        <a href={ADMIN_CONTACT.href} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
          admin di Discord
        </a>
        , lalu kirim buktinya di sini.
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2">
      {/* Latar putih supaya QR tetap terbaca di mode gelap. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={(img) => {
          // Gagal dimuat sebelum React terpasang: onError tidak terpanggil.
          if (img?.complete && img.naturalWidth === 0) setFailed(true);
        }}
        src={PAYMENT_QR_SRC}
        alt="QR pembayaran DANA Merchant RakoonApps"
        onError={() => setFailed(true)}
        className="w-full max-w-64 rounded-control border border-border bg-white p-2"
      />
      <Button asChild variant="outline" size="lg">
        <a href={PAYMENT_QR_SRC} download="qr-rakoonapps.png">
          <DownloadIcon /> Simpan QR
        </a>
      </Button>
    </div>
  );
}
