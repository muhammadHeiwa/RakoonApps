"use client";

import { SearchIcon } from "lucide-react";
import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { DetailStatusBadge, OrderStatusBadge } from "@/components/order-status-badge";
import { PaymentBreakdown } from "@/components/payment-breakdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import type { OrderCheckResult } from "@/server/services/order-check";
import { PaymentPanel } from "../payment-panel";
import { OrderProgress } from "./order-progress";
import { TestimonialDialog } from "./testimonial-dialog";
import { checkOrderAction, type OrderCheckState } from "./actions";

export function OrderCheckForm() {
  const [state, action, pending] = useActionState<OrderCheckState, FormData>(checkOrderAction, {});

  return (
    <>
      <Card>
        <CardContent className="pt-5">
          <form action={action} className="flex flex-col gap-4" noValidate>
            <FormField label="Kode order" htmlFor="orderCode" error={state.fieldErrors?.orderCode}>
              <Input
                id="orderCode"
                name="orderCode"
                defaultValue={state.orderCode}
                key={state.orderCode}
                placeholder="KRD20261213001ANB9P"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={40}
                required
                aria-invalid={state.fieldErrors?.orderCode ? true : undefined}
                className="h-11 uppercase"
              />
            </FormField>
            <FormField label="UID game" htmlFor="gameUid" error={state.fieldErrors?.gameUid}>
              <Input
                id="gameUid"
                name="gameUid"
                type="text"
                inputMode="numeric"
                placeholder="800123456"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={40}
                required
                aria-invalid={state.fieldErrors?.gameUid ? true : undefined}
                className="h-11"
              />
            </FormField>
            {state.error ? (
              <p className="rounded-control bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg" role="alert">
                {state.error}
              </p>
            ) : null}
            <Button type="submit" size="lg" disabled={pending}>
              <SearchIcon /> {pending ? "Mencari..." : "Cek pesanan"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {state.result ? <OrderCheckResultView result={state.result} gameUid={state.gameUid ?? ""} /> : null}
    </>
  );
}

function OrderCheckResultView({ result, gameUid }: { result: OrderCheckResult; gameUid: string }) {
  return (
    <Card aria-live="polite">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="break-all">{result.orderCode}</CardTitle>
          <p className="text-sm text-muted-foreground">Dipesan {formatDateTimeLabel(result.orderDate)}</p>
        </div>
        <OrderStatusBadge status={result.orderStatus} />
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Estimasi selesai</dt>
          <dd>{result.estimatedCompletion ? formatDateTimeLabel(result.estimatedCompletion) : "-"}</dd>
          <dt className="text-muted-foreground">Total</dt>
          <dd className="font-heading text-lg font-extrabold tabular-nums">{formatRupiah(result.total)}</dd>
        </dl>

        {result.paid ? (
          <section aria-label="Rincian pembayaran" className="rounded-control bg-muted px-3 py-3">
            <PaymentBreakdown amount={result.paid.amount} tip={result.paid.tip} totalLabel="Total dibayar" />
          </section>
        ) : null}

        {result.accounts.map((account) => (
          <section key={account.accountLabel} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{account.accountLabel}</h3>
            <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
              {account.items.map((item, index) => (
                <li key={index} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Qty {item.qty} ·{" "}
                      {item.subtotal !== null && Number(item.subtotal) > 0 ? formatRupiah(item.subtotal) : "Termasuk paket"}
                    </p>
                  </div>
                  <DetailStatusBadge status={item.detailStatus} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {result.progress.length > 0 ? <OrderProgress items={result.progress} today={result.today} /> : null}

        {result.payment && Number(result.total) > 0 ? (
          <div className="border-t border-border pt-5">
            <PaymentPanel
              key={`${result.orderCode}-${result.payment.status}`}
              orderCode={result.orderCode}
              gameUid={gameUid}
              totalPrice={result.total}
              payment={result.payment}
              autoCancel={result.autoCancel}
            />
          </div>
        ) : null}

        {result.testimonialStage ? (
          <TestimonialDialog
            key={`${result.orderCode}-${result.testimonialStage}`}
            orderCode={result.orderCode}
            gameUid={gameUid}
            stage={result.testimonialStage}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
