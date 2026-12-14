import { CalendarDaysIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DetailStatusBadge, OrderStatusBadge } from "@/components/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateLabel, todayJakarta } from "@/lib/format";
import { isLoggableDate, itemPeriod, PROGRESS_STATUS_META } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/session";
import { listProgressItems, PROGRESS_LIST_LIMIT, type ProgressListItem, type ProgressScope } from "@/server/services/progress";
import { ProgressBar } from "./progress-bar";

export const metadata: Metadata = { title: "Log progres" };

const SCOPES: { value: ProgressScope; label: string }[] = [
  { value: "active", label: "Berjalan" },
  { value: "all", label: "Semua" },
];

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await requireAdmin();
  const scope: ProgressScope = (await searchParams).scope === "all" ? "all" : "active";
  const today = todayJakarta();
  const rows = await listProgressItems(scope, today);

  return (
    <>
      <PageHeader
        title="Log progres"
        description={`Item per hari (daily). Hari ini ${formatDateLabel(today)}.`}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {SCOPES.map(({ value, label }) => (
          <Link
            key={value}
            href={value === "active" ? "/admin/progress" : `/admin/progress?scope=${value}`}
            className={cn(
              "rounded-pill border px-3 py-1 text-[13px] font-medium",
              value === scope ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface hover:bg-muted",
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Order</TableHead>
              <TableHead>Periode</TableHead>
              <TableHead>Progres</TableHead>
              <TableHead>Hari ini</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  {scope === "active" ? "Tidak ada item daily yang sedang berjalan." : "Belum ada item daily."}
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((row) => (
              <TableRow key={row.orderDetailId}>
                <TableCell>
                  <p className="font-medium">{row.productName}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.customerName} · {row.accountLabel}
                  </p>
                </TableCell>
                <TableCell>
                  <Link href={`/admin/orders/${row.orderId}`} className="font-medium text-primary hover:underline">
                    {row.orderCode}
                  </Link>
                  <div className="mt-1">
                    <OrderStatusBadge status={row.orderStatus} />
                  </div>
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  <PeriodLabel row={row} />
                </TableCell>
                <TableCell className="min-w-36">
                  <ProgressBar done={row.daysDone} missed={row.daysMissed} total={row.qty} />
                </TableCell>
                <TableCell>
                  <TodayCell row={row} today={today} />
                </TableCell>
                <TableCell>
                  <DetailStatusBadge status={row.detailStatus} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/progress/${row.orderDetailId}`}>
                        <CalendarDaysIcon /> Kalender
                      </Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {rows.length >= PROGRESS_LIST_LIMIT ? (
        <p className="mt-2 text-xs text-muted-foreground">Menampilkan {PROGRESS_LIST_LIMIT} item terbaru.</p>
      ) : null}
    </>
  );
}

function PeriodLabel({ row }: { row: ProgressListItem }) {
  const period = itemPeriod(row.startDate, row.endDate, row.qty);
  if (!period) return "Tanggal mulai belum diisi";
  return `${formatDateLabel(period.startDate)} – ${formatDateLabel(period.endDate)}`;
}

function TodayCell({ row, today }: { row: ProgressListItem; today: string }) {
  if (row.todayStatus) {
    const meta = PROGRESS_STATUS_META[row.todayStatus];
    return <Badge variant={meta.variant}>{meta.label}</Badge>;
  }
  const period = itemPeriod(row.startDate, row.endDate, row.qty);
  if (period && isLoggableDate(today, period.startDate, period.endDate, today)) {
    return <Badge variant="warning">Belum dicatat</Badge>;
  }
  return <span className="text-xs text-muted-foreground">-</span>;
}
