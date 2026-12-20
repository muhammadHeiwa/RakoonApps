import { CalendarDaysIcon, ClockIcon, Gamepad2Icon, PlusIcon, SearchIcon, UserIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { PaymentBreakdown } from "@/components/payment-breakdown";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ORDER_STATUSES } from "@/lib/constants";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/session";
import { countPendingProofs, listOrders } from "@/server/services/order";

export const metadata: Metadata = { title: "Pesanan" };

const REVIEW = "review"; // bukan status order: bukti pelanggan yang menunggu konfirmasi

type SearchParams = Promise<{ status?: string; q?: string; page?: string }>;

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const orderStatus = ORDER_STATUSES.find((value) => value === params.status);
  const needsReview = params.status === REVIEW;
  const status = needsReview ? REVIEW : orderStatus;
  const q = (params.q ?? "").slice(0, 50);
  const page = Math.max(1, Number(params.page) || 1);
  const [{ rows, total, pageSize }, reviewCount] = await Promise.all([
    listOrders({ status: orderStatus, needsReview, q, page }),
    countPendingProofs(),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const hrefWith = (next: { status?: string | null; page?: number }) => {
    const search = new URLSearchParams();
    const nextStatus = next.status === undefined ? status : next.status;
    if (nextStatus) search.set("status", nextStatus);
    if (q) search.set("q", q);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    const query = search.toString();
    return `/admin/orders${query ? `?${query}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Pesanan"
        description={`${total} pesanan`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/progress">
                <CalendarDaysIcon /> Log progres
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/orders/new">
                <PlusIcon /> Input order
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[null, REVIEW, ...ORDER_STATUSES].map((value) => {
          const active = (value ?? undefined) === status;
          return (
            <Link
              key={value ?? "all"}
              href={hrefWith({ status: value, page: 1 })}
              className={cn(
                "rounded-pill border px-3 py-1 text-[13px] font-medium",
                active ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface hover:bg-muted",
              )}
            >
              {value === null ? "Semua" : value === REVIEW ? `Perlu konfirmasi (${reviewCount})` : ORDER_STATUS_META[value as OrderStatus].label}
            </Link>
          );
        })}
        <form className="ml-auto flex gap-2" action="/admin/orders">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <Input name="q" defaultValue={q} placeholder="Kode, nama, atau UID game" className="w-56" aria-label="Cari pesanan" />
          <Button type="submit" variant="outline" size="icon" aria-label="Cari">
            <SearchIcon />
          </Button>
        </form>
      </div>

      {rows.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">Tidak ada pesanan.</Card>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
          {rows.map((order) => (
            <OrderCard key={order.orderId} order={order} />
          ))}
        </div>
      )}

      {pageCount > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" asChild disabled={page <= 1}>
            <Link href={hrefWith({ page: page - 1 })} aria-disabled={page <= 1} className={page <= 1 ? "pointer-events-none opacity-50" : undefined}>
              Sebelumnya
            </Link>
          </Button>
          <span className="text-muted-foreground">
            Halaman {page} dari {pageCount}
          </span>
          <Button variant="outline" size="sm" asChild>
            <Link
              href={hrefWith({ page: page + 1 })}
              aria-disabled={page >= pageCount}
              className={page >= pageCount ? "pointer-events-none opacity-50" : undefined}
            >
              Berikutnya
            </Link>
          </Button>
        </div>
      ) : null}
    </>
  );
}

type OrderRow = Awaited<ReturnType<typeof listOrders>>["rows"][number];

/** Kartu pesanan; seluruh kartu adalah link ke detail order. */
function OrderCard({ order }: { order: OrderRow }) {
  return (
    <Link
      href={`/admin/orders/${order.orderId}`}
      className="group flex flex-col gap-3 rounded-card border border-border bg-glass p-4 shadow-glass transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-sm font-semibold group-hover:text-primary">{order.orderCode}</p>
          <p className="text-xs text-muted-foreground">{formatDateTimeLabel(order.orderDate)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <OrderStatusBadge status={order.orderStatus} />
          {order.hasPendingProof ? <Badge variant="info">Perlu konfirmasi</Badge> : null}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-sm">
        <p className="flex items-center gap-2">
          <UserIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{order.customerName}</span>
          <span className="truncate text-xs text-muted-foreground">{order.customerUid ? `UID ${order.customerUid}` : "UID belum diisi"}</span>
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          <Gamepad2Icon className="size-4 shrink-0" />
          {order.gameCode} · {order.accountCount} akun{order.adminId === null ? " · Self order" : ""}
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          <ClockIcon className="size-4 shrink-0" />
          {order.estimatedCompletion ? `Estimasi ${formatDateTimeLabel(order.estimatedCompletion)}` : "Belum ada estimasi"}
        </p>
      </div>

      <div className="mt-auto border-t border-border pt-3">
        {order.pendingTip !== null ? (
          <PaymentBreakdown amount={order.totalPrice} tip={order.pendingTip} totalLabel="Total diharapkan" />
        ) : (
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">Total</span>
            <span className="font-heading text-lg font-extrabold tabular-nums">{formatRupiah(order.totalPrice)}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
