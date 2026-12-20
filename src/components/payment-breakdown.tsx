import { formatRupiah } from "@/lib/format";
import { transferTotal } from "@/lib/tip";
import { cn } from "@/lib/utils";

/** Rincian Total pesanan + Tip = total, dipakai di Cek pesanan dan detail order admin. */
export function PaymentBreakdown({
  amount,
  tip,
  totalLabel,
  className,
}: {
  amount: string;
  /** null = nominal tip belum diisi dengan benar. */
  tip: number | string | null;
  /** null = baris total ditampilkan sendiri oleh pemanggil. */
  totalLabel: string | null;
  className?: string;
}) {
  return (
    <dl className={cn("grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm tabular-nums", className)}>
      <dt className="text-muted-foreground">Total pesanan</dt>
      <dd className="text-right">{formatRupiah(amount)}</dd>
      <dt className="text-muted-foreground">Tip</dt>
      <dd className="text-right">{tip === null ? "-" : formatRupiah(tip)}</dd>
      {totalLabel !== null && tip !== null ? (
        <>
          <dt className="border-t border-border pt-1.5 font-medium">{totalLabel}</dt>
          <dd className="border-t border-border pt-1.5 text-right font-semibold">{formatRupiah(transferTotal(amount, tip))}</dd>
        </>
      ) : null}
    </dl>
  );
}
