import { CalendarDaysIcon, PlusIcon, SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ORDER_STATUSES } from "@/lib/constants";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/session";
import { listOrders } from "@/server/services/order";

export const metadata: Metadata = { title: "Pesanan" };

type SearchParams = Promise<{ status?: string; q?: string; page?: string }>;

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const status = ORDER_STATUSES.includes(params.status as OrderStatus) ? (params.status as OrderStatus) : undefined;
  const q = (params.q ?? "").slice(0, 50);
  const page = Math.max(1, Number(params.page) || 1);
  const { rows, total, pageSize } = await listOrders({ status, q, page });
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
        {[null, ...ORDER_STATUSES].map((value) => {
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
              {value ? ORDER_STATUS_META[value].label : "Semua"}
            </Link>
          );
        })}
        <form className="ml-auto flex gap-2" action="/admin/orders">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <Input name="q" defaultValue={q} placeholder="Kode, nama, atau no. WA" className="w-56" aria-label="Cari pesanan" />
          <Button type="submit" variant="outline" size="icon" aria-label="Cari">
            <SearchIcon />
          </Button>
        </form>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode order</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Pelanggan</TableHead>
              <TableHead>Game</TableHead>
              <TableHead className="text-right">Akun</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Estimasi selesai</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  Tidak ada pesanan.
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((order) => (
              <TableRow key={order.orderId}>
                <TableCell>
                  <Link href={`/admin/orders/${order.orderId}`} className="font-mono font-medium text-primary hover:underline">
                    {order.orderCode}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDateTimeLabel(order.orderDate)}</TableCell>
                <TableCell>
                  <p>{order.customerName}</p>
                  <p className="text-xs text-muted-foreground">{order.whatsappNumber}</p>
                </TableCell>
                <TableCell>{order.gameCode}</TableCell>
                <TableCell className="text-right tabular-nums">{order.accountCount}</TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(order.totalPrice)}</TableCell>
                <TableCell>
                  <OrderStatusBadge status={order.orderStatus} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {order.estimatedCompletion ? formatDateTimeLabel(order.estimatedCompletion) : "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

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
