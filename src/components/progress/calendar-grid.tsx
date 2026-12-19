import { CheckIcon, XIcon } from "lucide-react";
import { formatDateLabel } from "@/lib/format";
import { PROGRESS_STATUS_META, type CalendarMonth, type ProgressStatus } from "@/lib/progress";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const STATUS_CELL: Record<ProgressStatus, string> = {
  done: "bg-status-success-bg text-status-success-fg border-status-success-fg/30",
  missed: "bg-status-warning-bg text-status-warning-fg border-status-warning-fg/30",
};

export type CalendarLog = { logDate: string; progressStatus: ProgressStatus; notes?: string | null };

/**
 * Tampilan kalender progres harian per bulan, dipakai admin dan Cek pesanan.
 * Tanpa `onSelect` kalender hanya untuk dilihat.
 */
export function CalendarGrid({
  months,
  logs,
  startDate,
  endDate,
  today,
  isSelectable,
  onSelect,
}: {
  months: CalendarMonth[];
  logs: CalendarLog[];
  startDate: string;
  endDate: string;
  today: string;
  isSelectable?: (date: string) => boolean;
  onSelect?: (date: string) => void;
}) {
  const byDate = new Map(logs.map((log) => [log.logDate, log]));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {months.map((month) => (
          <section key={month.key} aria-label={`${MONTHS[month.month - 1]} ${month.year}`}>
            <h3 className="mb-2 font-heading text-base font-bold">
              {MONTHS[month.month - 1]} {month.year}
            </h3>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-1 font-medium text-muted-foreground">
                  {day}
                </div>
              ))}
              {month.weeks.flat().map((cell) => {
                if (!cell.inMonth) return <div key={cell.date} aria-hidden />;
                const inPeriod = cell.date >= startDate && cell.date <= endDate;
                const log = byDate.get(cell.date);
                const clickable = onSelect !== undefined && (isSelectable?.(cell.date) ?? false);
                const label = `${formatDateLabel(cell.date)}${log ? `: ${PROGRESS_STATUS_META[log.progressStatus].label}` : ""}`;
                const className = cn(
                  "relative flex aspect-square min-h-10 flex-col items-center justify-center gap-0.5 rounded-control border text-sm tabular-nums",
                  !inPeriod && "border-transparent text-muted-foreground/50",
                  inPeriod && !log && "border-border bg-surface",
                  log && STATUS_CELL[log.progressStatus],
                  cell.date === today && "ring-2 ring-primary ring-offset-1 ring-offset-surface",
                  clickable ? "cursor-pointer hover:border-primary" : "cursor-default",
                );
                const content = (
                  <>
                    {cell.day}
                    {log ? (
                      log.progressStatus === "done" ? <CheckIcon className="size-3.5" /> : <XIcon className="size-3.5" />
                    ) : null}
                    {log?.notes ? <span className="absolute top-1 right-1 size-1.5 rounded-pill bg-current" aria-hidden /> : null}
                  </>
                );
                return onSelect ? (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={!clickable}
                    onClick={() => onSelect(cell.date)}
                    aria-label={label}
                    title={log?.notes ?? undefined}
                    className={className}
                  >
                    {content}
                  </button>
                ) : (
                  <div key={cell.date} role="img" aria-label={label} className={className}>
                    {content}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className={cn("size-3 rounded-sm border", STATUS_CELL.done)} /> {PROGRESS_STATUS_META.done.label}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className={cn("size-3 rounded-sm border", STATUS_CELL.missed)} /> {PROGRESS_STATUS_META.missed.label}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3 rounded-sm border border-border bg-surface" /> Belum dicatat
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3 rounded-sm ring-2 ring-primary" /> Hari ini
      </span>
    </div>
  );
}
