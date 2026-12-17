import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DetailStatusBadge, OrderStatusBadge } from "@/components/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateLabel, todayJakarta } from "@/lib/format";
import {
  buildCalendarMonths,
  daysBetweenInclusive,
  itemPeriod,
  lastLoggableDate,
  trackedEndDate,
  weeklySlots,
} from "@/lib/progress";
import { requireAdmin } from "@/server/auth/session";
import { isDiscordConfigured } from "@/server/discord/client";
import { getProgressItem } from "@/server/services/progress";
import { ProgressBar } from "../progress-bar";
import { ProgressCalendar } from "./progress-calendar";
import { WeeklySlots } from "./weekly-slots";

export const metadata: Metadata = { title: "Progres item" };

export default async function ProgressDetailPage({ params }: { params: Promise<{ detailId: string }> }) {
  await requireAdmin();
  const detailId = Number((await params).detailId);
  if (!Number.isInteger(detailId) || detailId <= 0) notFound();
  const item = await getProgressItem(detailId);
  if (!item) notFound();

  const today = todayJakarta();
  const weekly = item.progressTracking === "weekly";
  const unit = weekly ? "minggu" : "hari";
  const period = weekly
    ? item.startDate
      ? { startDate: item.startDate, endDate: item.endDate ?? trackedEndDate("weekly", item.startDate, item.qty)! }
      : null
    : itemPeriod(item.startDate, item.endDate, item.qty);
  const slots = weekly && item.startDate ? weeklySlots(item.startDate, item.qty) : [];
  const done = item.logs.filter((log) => log.progressStatus === "done").length;
  const missed = item.logs.length - done;
  const total = weekly ? item.qty : period ? daysBetweenInclusive(period.startDate, period.endDate) : item.qty;
  let unloggedSoFar = 0;
  if (weekly) {
    const started = slots.filter((slot) => slot.startDate <= today);
    const logged = new Set(item.logs.map((log) => log.logDate));
    unloggedSoFar = started.filter((slot) => !logged.has(slot.startDate)).length;
  } else if (period) {
    const lastLoggable = lastLoggableDate(period.startDate, period.endDate, today);
    unloggedSoFar = lastLoggable
      ? daysBetweenInclusive(period.startDate, lastLoggable) - item.logs.filter((log) => log.logDate <= lastLoggable).length
      : 0;
  }
  const ticketOpen = item.discordTicketId !== null && item.ticketClosedAt === null && isDiscordConfigured();

  const blockedReason =
    item.orderStatus !== "in_progress"
      ? "Log hanya bisa diisi saat order berstatus Dikerjakan. Ubah status order di halaman detail order."
      : item.detailStatus === "cancelled"
        ? "Item ini dibatalkan."
        : !period
          ? "Tanggal mulai item belum diisi. Isi lewat tombol ubah item di halaman detail order."
          : null;

  return (
    <>
      <Link href="/admin/progress" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Log progres
      </Link>
      <PageHeader
        title={item.productName}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <DetailStatusBadge status={item.detailStatus} />
            <Link href={`/admin/orders/${item.orderId}`} className="font-medium text-primary hover:underline">
              {item.orderCode}
            </Link>
            <OrderStatusBadge status={item.orderStatus} />
            {item.customerName} · {item.accountLabel}
            {item.gameUid ? ` (UID ${item.gameUid})` : ""}
          </span>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card>
          <CardHeader>
            <CardTitle>{weekly ? "Daftar minggu" : "Kalender"}</CardTitle>
            {blockedReason ? <p className="text-sm text-muted-foreground">{blockedReason}</p> : null}
          </CardHeader>
          <CardContent>
            {period && weekly ? (
              <WeeklySlots
                orderDetailId={item.orderDetailId}
                productName={item.productName}
                ticketOpen={ticketOpen}
                slots={slots}
                qty={item.qty}
                startDate={period.startDate}
                logs={item.logs}
                today={today}
                editable={blockedReason === null}
              />
            ) : period ? (
              <ProgressCalendar
                orderDetailId={item.orderDetailId}
                months={buildCalendarMonths(period.startDate, period.endDate)}
                logs={item.logs}
                startDate={period.startDate}
                endDate={period.endDate}
                today={today}
                editable={blockedReason === null}
                productName={item.productName}
                ticketOpen={ticketOpen}
              />
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Periode belum ditentukan.</p>
            )}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Ringkasan</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <ProgressBar done={done} missed={missed} total={total} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-muted-foreground">Periode</dt>
              <dd>
                {period ? `${formatDateLabel(period.startDate)} – ${formatDateLabel(period.endDate)}` : "-"}
              </dd>
              <dt className="text-muted-foreground">Target</dt>
              <dd className="tabular-nums">{item.qty} {unit}</dd>
              <dt className="text-muted-foreground">Selesai</dt>
              <dd className="tabular-nums">{done} {unit}</dd>
              <dt className="text-muted-foreground">Terlewat</dt>
              <dd className="tabular-nums">{missed} {unit}</dd>
              <dt className="text-muted-foreground">Belum dicatat</dt>
              <dd className="tabular-nums">
                {unloggedSoFar} {unit}
                <span className="text-muted-foreground"> (s/d hari ini)</span>
              </dd>
            </dl>
            <p className="text-xs text-muted-foreground">
              {weekly
                ? "Satu log per minggu. Item otomatis menjadi Selesai setelah semua minggu ditandai Selesai; minggu terlewat tidak menyelesaikan item, ubah statusnya manual bila perlu."
                : "Hari terlewat hanya dicatat; tanggal selesai tidak bergeser. Item otomatis menjadi Selesai setelah semua hari di periode tercatat."}
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
