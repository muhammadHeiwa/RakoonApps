import { CalendarDaysIcon, ListChecksIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DetailStatusBadge, OrderStatusBadge } from "@/components/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { ProgressBar } from "@/components/progress/progress-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateLabel, todayJakarta } from "@/lib/format";
import {
  currentWeekStart,
  isLoggableDate,
  itemPeriod,
  PROGRESS_STATUS_META,
  PROGRESS_TRACKING_LABELS,
  trackedEndDate,
} from "@/lib/progress";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/session";
import { listProgressItems, PROGRESS_LIST_LIMIT, type ProgressListItem, type ProgressScope } from "@/server/services/progress";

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
        description={`Item harian & mingguan. Hari ini ${formatDateLabel(today)}.`}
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

      {rows.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          {scope === "active" ? "Tidak ada item harian/mingguan yang sedang berjalan." : "Belum ada item harian/mingguan."}
        </Card>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
          {rows.map((row) => (
            <ProgressCard key={row.orderDetailId} row={row} today={today} />
          ))}
        </div>
      )}
      {rows.length >= PROGRESS_LIST_LIMIT ? (
        <p className="mt-2 text-xs text-muted-foreground">Menampilkan {PROGRESS_LIST_LIMIT} item terbaru.</p>
      ) : null}
    </>
  );
}

function ProgressCard({ row, today }: { row: ProgressListItem; today: string }) {
  const weekly = row.progressTracking === "weekly";
  const Icon = weekly ? ListChecksIcon : CalendarDaysIcon;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{row.productName}</p>
          <p className="text-xs text-muted-foreground">{PROGRESS_TRACKING_LABELS[row.progressTracking]}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row.customerName} · {row.accountLabel}
          </p>
        </div>
        <DetailStatusBadge status={row.detailStatus} />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/admin/orders/${row.orderId}`} className="font-mono text-[13px] font-medium text-primary hover:underline">
          {row.orderCode}
        </Link>
        <OrderStatusBadge status={row.orderStatus} />
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5 shrink-0" />
        <PeriodLabel row={row} />
      </p>

      <ProgressBar done={row.daysDone} missed={row.daysMissed} total={row.qty} unit={weekly ? "minggu" : "hari"} />

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {weekly ? "Minggu ini" : "Hari ini"} <TodayCell row={row} today={today} />
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={`/admin/progress/${row.orderDetailId}`}>
            <Icon /> {weekly ? "Daftar minggu" : "Kalender"}
          </Link>
        </Button>
      </div>
    </Card>
  );
}

function PeriodLabel({ row }: { row: ProgressListItem }) {
  const period =
    row.progressTracking === "weekly"
      ? row.startDate
        ? { startDate: row.startDate, endDate: row.endDate ?? trackedEndDate("weekly", row.startDate, row.qty)! }
        : null
      : itemPeriod(row.startDate, row.endDate, row.qty);
  if (!period) return "Tanggal mulai belum diisi";
  return `${formatDateLabel(period.startDate)} – ${formatDateLabel(period.endDate)}`;
}

function TodayCell({ row, today }: { row: ProgressListItem; today: string }) {
  if (row.todayStatus) {
    const meta = PROGRESS_STATUS_META[row.todayStatus];
    return <Badge variant={meta.variant}>{meta.label}</Badge>;
  }
  if (row.progressTracking === "weekly") {
    // minggu berjalan = slot yang memuat hari ini
    if (row.startDate && currentWeekStart(row.startDate, row.qty, today)) {
      return <Badge variant="warning">Belum dicatat</Badge>;
    }
    return <span className="text-xs text-muted-foreground">-</span>;
  }
  const period = itemPeriod(row.startDate, row.endDate, row.qty);
  if (period && isLoggableDate(today, period.startDate, period.endDate, today)) {
    return <Badge variant="warning">Belum dicatat</Badge>;
  }
  return <span className="text-xs text-muted-foreground">-</span>;
}
