"use client";

import { CheckIcon, PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatWeekRange } from "@/lib/format";
import { isLoggableWeek, PROGRESS_STATUS_META, type WeekSlot } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { confirmedLabel, LogDialog, type Log } from "./log-dialog";

const slotLabel = (slot: WeekSlot) => `Minggu ${slot.index} (${formatWeekRange(slot.startDate, slot.endDate)})`;

/** Daftar slot minggu item mingguan. Slot yang sudah dimulai (≤ hari ini) bisa dicatat Selesai/Terlewat. */
export function WeeklySlots({
  orderDetailId,
  productName,
  ticketOpen,
  slots,
  qty,
  startDate,
  logs,
  today,
  editable,
}: {
  orderDetailId: number;
  productName: string;
  /** Akun item punya tiket Discord terbuka (opsi "kirim juga ke tiket"). */
  ticketOpen: boolean;
  slots: WeekSlot[];
  qty: number;
  startDate: string;
  logs: Log[];
  today: string;
  editable: boolean;
}) {
  const byDate = new Map(logs.map((log) => [log.logDate, log]));
  const [selected, setSelected] = useState<WeekSlot | null>(null);

  return (
    <>
      <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
        {slots.map((slot) => {
          const log = byDate.get(slot.startDate);
          const current = today >= slot.startDate && today <= slot.endDate;
          const clickable = editable && isLoggableWeek(slot.startDate, startDate, qty, today);
          const audit = log ? confirmedLabel(log) : null;
          return (
            <li
              key={slot.index}
              className={cn("flex flex-wrap items-center justify-between gap-3 p-3", current && "bg-primary-soft/50")}
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {slotLabel(slot)}
                  {current ? <span className="ml-2 text-xs font-normal text-primary">Minggu ini</span> : null}
                </p>
                {log?.notes ? <p className="text-sm text-muted-foreground">{log.notes}</p> : null}
                {audit ? <p className="text-xs text-muted-foreground">{audit}</p> : null}
              </div>
              <div className="flex items-center gap-2">
                {log ? (
                  <Badge variant={PROGRESS_STATUS_META[log.progressStatus].variant}>
                    {log.progressStatus === "done" ? <CheckIcon /> : <XIcon />}
                    {PROGRESS_STATUS_META[log.progressStatus].label}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {slot.startDate > today ? "Belum dimulai" : "Belum dicatat"}
                  </span>
                )}
                {clickable ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setSelected(slot)}>
                    <PencilIcon /> {log ? "Ubah" : "Catat"}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {selected ? (
        <LogDialog
          key={selected.startDate}
          orderDetailId={orderDetailId}
          productName={productName}
          ticketOpen={ticketOpen}
          logDate={selected.startDate}
          slotLabel={slotLabel(selected)}
          log={byDate.get(selected.startDate)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
