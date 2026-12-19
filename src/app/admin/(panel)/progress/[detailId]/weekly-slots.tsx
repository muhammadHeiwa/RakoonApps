"use client";

import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { WeekList, weekSlotLabel } from "@/components/progress/week-list";
import { Button } from "@/components/ui/button";
import { isLoggableWeek, type WeekSlot } from "@/lib/progress";
import { confirmedLabel, LogDialog, type Log } from "./log-dialog";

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
      <WeekList
        slots={slots}
        logs={logs}
        today={today}
        renderInfo={(slot) => {
          const log = byDate.get(slot.startDate);
          const audit = log ? confirmedLabel(log) : null;
          return (
            <>
              {log?.notes ? <p className="text-sm text-muted-foreground">{log.notes}</p> : null}
              {audit ? <p className="text-xs text-muted-foreground">{audit}</p> : null}
            </>
          );
        }}
        renderAction={(slot) =>
          editable && isLoggableWeek(slot.startDate, startDate, qty, today) ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setSelected(slot)}>
              <PencilIcon /> {byDate.has(slot.startDate) ? "Ubah" : "Catat"}
            </Button>
          ) : null
        }
      />

      {selected ? (
        <LogDialog
          key={selected.startDate}
          orderDetailId={orderDetailId}
          productName={productName}
          ticketOpen={ticketOpen}
          logDate={selected.startDate}
          slotLabel={weekSlotLabel(selected)}
          log={byDate.get(selected.startDate)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
