"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { formatDateTimeLabel } from "@/lib/format";
import { PROGRESS_STATUS_META, type ProgressStatus } from "@/lib/progress";
import { TICKET_MESSAGE_MAX } from "@/lib/validation/ticket";
import { deleteProgressLogAction, saveProgressLogAction } from "../actions";

export type Log = {
  logDate: string;
  progressStatus: ProgressStatus;
  notes: string | null;
  confirmedByName: string | null;
  confirmedAt: string | null;
};

/** "Dicatat oleh Admin, 18 December 2026, 10:00:00" (kosong untuk log lama tanpa data pencatat). */
export function confirmedLabel(log: Log): string | null {
  if (!log.confirmedAt) return null;
  return `Dicatat ${log.confirmedByName ? `oleh ${log.confirmedByName}, ` : ""}${formatDateTimeLabel(log.confirmedAt)}`;
}

/** Teks awal pesan Discord; admin bebas mengubahnya sebelum dikirim. */
const defaultTicketText = (productName: string, slotLabel: string, status: ProgressStatus, notes: string) =>
  `Progres ${productName} - ${slotLabel}: ${PROGRESS_STATUS_META[status].label}${notes.trim() ? ` (${notes.trim()})` : ""}`;

/**
 * Dialog catat satu slot progres: satu hari (harian) atau satu minggu (mingguan).
 * `logDate` = tanggal log (harian) atau tanggal awal minggu (mingguan); `slotLabel` dipakai di judul & pesan Discord.
 */
export function LogDialog({
  orderDetailId,
  productName,
  ticketOpen,
  logDate,
  slotLabel,
  log,
  onClose,
}: {
  orderDetailId: number;
  productName: string;
  ticketOpen: boolean;
  logDate: string;
  slotLabel: string;
  log: Log | undefined;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<ProgressStatus>(log?.progressStatus ?? "done");
  const [notes, setNotes] = useState(log?.notes ?? "");
  const [sendTicket, setSendTicket] = useState(false);
  const [ticketText, setTicketText] = useState("");
  const [pending, startTransition] = useTransition();
  const audit = log ? confirmedLabel(log) : null;

  const run = (action: () => Promise<ActionResult<{ warning?: string }>>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data?.warning) toast.warning(result.message);
      else toast.success(result.message ?? "Tersimpan.");
      onClose();
    });

  const save = () =>
    run(() =>
      saveProgressLogAction(
        orderDetailId,
        { logDate, progressStatus: status, notes },
        sendTicket ? { message: ticketText, mention: true } : undefined,
      ),
    );

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log {slotLabel}</DialogTitle>
          <DialogDescription>
            Jangan menulis password atau data login akun di catatan.
            {audit ? <span className="mt-1 block">{audit}.</span> : null}
          </DialogDescription>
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
          {ticketOpen ? (
            <div className="flex flex-col gap-2 rounded-control border border-border p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="progress-send-ticket"
                  checked={sendTicket}
                  onChange={(e) => {
                    setSendTicket(e.target.checked);
                    if (e.target.checked && !ticketText) setTicketText(defaultTicketText(productName, slotLabel, status, notes));
                  }}
                />
                <Label htmlFor="progress-send-ticket" className="font-normal">
                  Kirim juga ke tiket Discord (mention pelanggan)
                </Label>
              </div>
              {sendTicket ? (
                <Textarea
                  aria-label="Pesan untuk tiket Discord"
                  value={ticketText}
                  maxLength={TICKET_MESSAGE_MAX}
                  rows={3}
                  onChange={(e) => setTicketText(e.target.value)}
                />
              ) : null}
            </div>
          ) : null}
        </div>
        <DialogFooter className="sm:justify-between">
          {log ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              disabled={pending}
              onClick={() => run(() => deleteProgressLogAction(orderDetailId, logDate))}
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
            <Button type="button" disabled={pending || (sendTicket && ticketText.trim() === "")} onClick={save}>
              {pending ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
