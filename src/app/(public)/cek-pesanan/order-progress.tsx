import { CalendarDaysIcon, ChevronDownIcon, ListChecksIcon } from "lucide-react";
import { DetailStatusBadge } from "@/components/order-status-badge";
import { CalendarGrid } from "@/components/progress/calendar-grid";
import { ProgressBar } from "@/components/progress/progress-bar";
import { WeekList } from "@/components/progress/week-list";
import { formatDateLabel } from "@/lib/format";
import { buildCalendarMonths, PROGRESS_TRACKING_LABELS, progressSummary } from "@/lib/progress";
import type { PublicProgressItem } from "@/server/services/progress";

const unitOf = (tracking: PublicProgressItem["progressTracking"]) => (tracking === "weekly" ? "minggu" : "hari");

/** Progres item harian & mingguan untuk pelanggan (hanya tampil, tanpa catatan admin). */
export function OrderProgress({ items, today }: { items: PublicProgressItem[]; today: string }) {
  const rows = items.map((item) => ({ item, summary: progressSummary(item, today) }));
  const totals = (["daily", "weekly"] as const).flatMap((tracking) => {
    const group = rows.filter((row) => row.item.progressTracking === tracking);
    if (group.length === 0) return [];
    const sum = (key: "done" | "missed" | "total") => group.reduce((value, row) => value + row.summary[key], 0);
    return [{ tracking, done: sum("done"), missed: sum("missed"), total: sum("total") }];
  });

  return (
    <section className="flex flex-col gap-4 border-t border-border pt-5" aria-labelledby="order-progress">
      <h3 id="order-progress" className="font-heading text-base font-bold">
        Progres harian & mingguan
      </h3>

      <div className="flex flex-col gap-3 rounded-control bg-muted/50 p-3">
        {totals.map(({ tracking, done, missed, total }) => (
          <div key={tracking}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-medium">{PROGRESS_TRACKING_LABELS[tracking]}</span>
              <span className="font-semibold tabular-nums">{total > 0 ? Math.floor((done / total) * 100) : 0}%</span>
            </div>
            <ProgressBar done={done} missed={missed} total={total} unit={unitOf(tracking)} />
          </div>
        ))}
      </div>

      {rows.map(({ item, summary }) => {
        const weekly = item.progressTracking === "weekly";
        const unit = unitOf(item.progressTracking);
        const Icon = weekly ? ListChecksIcon : CalendarDaysIcon;
        const { period } = summary;
        return (
          <article key={item.orderDetailId} className="flex flex-col gap-3 rounded-control border border-border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {item.accountLabel} · {PROGRESS_TRACKING_LABELS[item.progressTracking]}
                </p>
              </div>
              <DetailStatusBadge status={item.detailStatus} />
            </div>
            <ProgressBar done={summary.done} missed={summary.missed} total={summary.total} unit={unit} />
            {period ? (
              <>
                <p className="text-xs text-muted-foreground">
                  {formatDateLabel(period.startDate)} – {formatDateLabel(period.endDate)}
                  {summary.unloggedSoFar > 0 ? ` · ${summary.unloggedSoFar} ${unit} belum dicatat s/d hari ini` : ""}
                </p>
                <details className="group" open={rows.length === 1}>
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
                    <Icon className="size-4" /> {weekly ? "Daftar minggu" : "Kalender"}
                    <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="pt-2">
                    {weekly ? (
                      <WeekList slots={summary.slots} logs={item.logs} today={today} />
                    ) : (
                      <CalendarGrid
                        months={buildCalendarMonths(period.startDate, period.endDate)}
                        logs={item.logs}
                        startDate={period.startDate}
                        endDate={period.endDate}
                        today={today}
                      />
                    )}
                  </div>
                </details>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Tanggal mulai belum ditentukan admin.</p>
            )}
          </article>
        );
      })}
    </section>
  );
}
