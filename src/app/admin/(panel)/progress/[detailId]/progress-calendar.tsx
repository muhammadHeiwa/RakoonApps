"use client";

import { useState } from "react";
import { CalendarGrid } from "@/components/progress/calendar-grid";
import { formatDateLabel } from "@/lib/format";
import { isLoggableDate, type CalendarMonth } from "@/lib/progress";
import { confirmedLabel, LogDialog, type Log } from "./log-dialog";

/** Kalender per bulan. Klik tanggal di periode (s/d hari ini) untuk mencatat done/missed. */
export function ProgressCalendar({
  orderDetailId,
  months,
  logs,
  startDate,
  endDate,
  today,
  editable,
  productName,
  ticketOpen,
}: {
  orderDetailId: number;
  productName: string;
  /** Akun item punya tiket Discord terbuka (opsi "kirim juga ke tiket"). */
  ticketOpen: boolean;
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
      <CalendarGrid
        months={months}
        logs={logs}
        startDate={startDate}
        endDate={endDate}
        today={today}
        isSelectable={(date) => editable && isLoggableDate(date, startDate, endDate, today)}
        onSelect={setSelected}
      />

      {logs.some((log) => log.notes) ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Catatan</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {logs
              .filter((log) => log.notes)
              .map((log) => (
                <li key={log.logDate}>
                  <span className="text-muted-foreground">{formatDateLabel(log.logDate)}:</span> {log.notes}
                  {confirmedLabel(log) ? <span className="text-xs text-muted-foreground"> · {confirmedLabel(log)}</span> : null}
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {selected ? (
        <LogDialog
          key={selected}
          orderDetailId={orderDetailId}
          productName={productName}
          ticketOpen={ticketOpen}
          logDate={selected}
          slotLabel={formatDateLabel(selected)}
          log={byDate.get(selected)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}
