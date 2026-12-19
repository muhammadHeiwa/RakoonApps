import { CheckIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatWeekRange } from "@/lib/format";
import { PROGRESS_STATUS_META, type ProgressStatus, type WeekSlot } from "@/lib/progress";
import { cn } from "@/lib/utils";

export const weekSlotLabel = (slot: WeekSlot) => `Minggu ${slot.index} (${formatWeekRange(slot.startDate, slot.endDate)})`;

/** Daftar minggu item mingguan, dipakai admin dan Cek pesanan. `renderInfo` / `renderAction` hanya untuk admin. */
export function WeekList({
  slots,
  logs,
  today,
  renderInfo,
  renderAction,
}: {
  slots: WeekSlot[];
  logs: { logDate: string; progressStatus: ProgressStatus }[];
  today: string;
  renderInfo?: (slot: WeekSlot) => React.ReactNode;
  renderAction?: (slot: WeekSlot) => React.ReactNode;
}) {
  const byDate = new Map(logs.map((log) => [log.logDate, log]));
  return (
    <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
      {slots.map((slot) => {
        const log = byDate.get(slot.startDate);
        const current = today >= slot.startDate && today <= slot.endDate;
        return (
          <li
            key={slot.index}
            className={cn("flex flex-wrap items-center justify-between gap-3 p-3", current && "bg-primary-soft/50")}
          >
            <div className="min-w-0">
              <p className="font-medium">
                {weekSlotLabel(slot)}
                {current ? <span className="ml-2 text-xs font-normal text-primary">Minggu ini</span> : null}
              </p>
              {renderInfo?.(slot)}
            </div>
            <div className="flex items-center gap-2">
              {log ? (
                <Badge variant={PROGRESS_STATUS_META[log.progressStatus].variant}>
                  {log.progressStatus === "done" ? <CheckIcon /> : <XIcon />}
                  {PROGRESS_STATUS_META[log.progressStatus].label}
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">{slot.startDate > today ? "Belum dimulai" : "Belum dicatat"}</span>
              )}
              {renderAction?.(slot)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
