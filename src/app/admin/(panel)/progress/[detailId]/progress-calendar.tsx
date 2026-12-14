"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatDateLabel } from "@/lib/format";
import { isLoggableDate, PROGRESS_STATUS_META, type CalendarMonth, type ProgressStatus } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { deleteProgressLogAction, saveProgressLogAction } from "../actions";

type Log = { logDate: string; progressStatus: ProgressStatus; notes: string | null };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const STATUS_CELL: Record<ProgressStatus, string> = {
  done: "bg-status-success-bg text-status-success-fg border-status-success-fg/30",
  missed: "bg-status-warning-bg text-status-warning-fg border-status-warning-fg/30",
};

/** Kalender per bulan. Klik tanggal di periode (s/d hari ini) untuk mencatat done/missed. */
export function ProgressCalendar({
  orderDetailId,
  months,
  logs,
  startDate,
  endDate,
  today,
  editable,
}: {
  orderDetailId: number;
  months: CalendarMonth[];
  logs: Log[];
  startDate: string;
  endDate: string;
  today: string;
  editable: boolean;
}) {
  const byDate = new Map(logs.map((log) => [log.logDate, log]));
  const [selected, setSelected] = useState<string | null>(null);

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
                const clickable = editable && isLoggableDate(cell.date, startDate, endDate, today);
                const label = `${formatDateLabel(cell.date)}${log ? `: ${PROGRESS_STATUS_META[log.progressStatus].label}` : ""}`;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={!clickable}
                    onClick={() => setSelected(cell.date)}
                    aria-label={label}
                    title={log?.notes ?? undefined}
                    className={cn(
                      "relative flex aspect-square min-h-10 flex-col items-center justify-center gap-0.5 rounded-control border text-sm tabular-nums",
                      !inPeriod && "border-transparent text-muted-foreground/50",
                      inPeriod && !log && "border-border bg-surface",
                      log && STATUS_CELL[log.progressStatus],
                      cell.date === today && "ring-2 ring-primary ring-offset-1 ring-offset-surface",
                      clickable ? "cursor-pointer hover:border-primary" : "cursor-default",
                    )}
                  >
                    {cell.day}
                    {log ? (
                      log.progressStatus === "done" ? <CheckIcon className="size-3.5" /> : <XIcon className="size-3.5" />
                    ) : null}
                    {log?.notes ? <span className="absolute top-1 right-1 size-1.5 rounded-pill bg-current" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <Legend />

      {logs.some((log) => log.notes) ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Catatan</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {logs
              .filter((log) => log.notes)
              .map((log) => (
                <li key={log.logDate}>
                  <span className="text-muted-foreground">{formatDateLabel(log.logDate)}:</span> {log.notes}
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {selected ? (
        <LogDialog
          key={selected}
          orderDetailId={orderDetailId}
          date={selected}
          log={byDate.get(selected)}
          onClose={() => setSelected(null)}
        />
      ) : null}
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

function LogDialog({
  orderDetailId,
  date,
  log,
  onClose,
}: {
  orderDetailId: number;
  date: string;
  log: Log | undefined;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<ProgressStatus>(log?.progressStatus ?? "done");
  const [notes, setNotes] = useState(log?.notes ?? "");
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message ?? "Tersimpan.");
        onClose();
      } else {
        toast.error(result.error);
      }
    });

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log {formatDateLabel(date)}</DialogTitle>
          <DialogDescription>Jangan menulis password atau data login akun di catatan.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">Status</legend>
            {(["done", "missed"] as const).map((value) => (
              <Button
                key={value}
                type="button"
                variant={status === value ? "default" : "outline"}
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
              >
                {value === "done" ? <CheckIcon /> : <XIcon />}
                {PROGRESS_STATUS_META[value].label}
              </Button>
            ))}
          </fieldset>
          <FormField label="Catatan (opsional)" htmlFor="progress-notes" hint={`${notes.length}/255`}>
            <Textarea
              id="progress-notes"
              value={notes}
              maxLength={255}
              rows={3}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. akun sedang dipakai pelanggan"
            />
          </FormField>
        </div>
        <DialogFooter className="sm:justify-between">
          {log ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              disabled={pending}
              onClick={() => run(() => deleteProgressLogAction(orderDetailId, date))}
            >
              Hapus log
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button
              type="button"
              disabled={pending}
              onClick={() => run(() => saveProgressLogAction(orderDetailId, { logDate: date, progressStatus: status, notes }))}
            >
              {pending ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
