"use client";

import { ExternalLinkIcon, MessageSquarePlusIcon, SendIcon, XCircleIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { formatDateTimeLabel } from "@/lib/format";
import { OPEN_TICKET_NOTE_MAX, TICKET_MESSAGE_MAX } from "@/lib/validation/ticket";
import { broadcastAction, closeTicketAction, openTicketAction } from "../ticket-actions";

export type TicketAccount = {
  orderAccountId: number;
  accountLabel: string;
  discordTicketId: string | null;
  ticketClosedAt: string | null;
};

const isOpen = (a: TicketAccount) => a.discordTicketId !== null && a.ticketClosedAt === null;

function toastResult(result: ActionResult<{ warning?: string }>) {
  if (!result.ok) toast.error(result.error);
  else if (result.data?.warning) toast.warning(result.message);
  else toast.success(result.message ?? "Berhasil.");
  return result.ok;
}

/** Tiket Discord per akun: buat, kirim pesan (broadcast), tutup. Semua pesan ditulis admin. */
export function TicketCard({
  orderId,
  accounts,
  guildId,
  hasOrderDiscord,
  canOpen,
}: {
  orderId: number;
  accounts: TicketAccount[];
  /** Null bila integrasi Discord belum dikonfigurasi. */
  guildId: string | null;
  /** Order sudah punya Discord User ID (tb_order.discord_user_id). */
  hasOrderDiscord: boolean;
  canOpen: boolean;
}) {
  const openAccounts = accounts.filter(isOpen);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>Tiket Discord</CardTitle>
        {guildId && openAccounts.length > 0 ? <MessageDialog orderId={orderId} accounts={openAccounts} /> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {!guildId ? (
          <p className="text-muted-foreground">Integrasi Discord belum dikonfigurasi (cek variabel DISCORD_* di .env).</p>
        ) : (
          <>
            {canOpen && !hasOrderDiscord ? (
              <p className="rounded-control bg-status-warning-bg px-3 py-2 text-status-warning-fg">
                Discord User ID order ini belum diisi, jadi tiket belum bisa dibuat. Isi lewat tombol Ubah di kartu Estimasi & catatan.
              </p>
            ) : null}
            <ul className="flex flex-col divide-y divide-border">
              {accounts.map((account) => (
                <li key={account.orderAccountId} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0">
                  <div className="min-w-0">
                    <p className="font-medium">{account.accountLabel}</p>
                    {isOpen(account) ? (
                      <a
                        href={`https://discord.com/channels/${guildId}/${account.discordTicketId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        Buka channel <ExternalLinkIcon className="size-3" />
                      </a>
                    ) : account.ticketClosedAt ? (
                      <p className="text-xs text-muted-foreground">Ditutup {formatDateTimeLabel(account.ticketClosedAt)}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Belum ada tiket</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {isOpen(account) ? (
                      <>
                        <Badge variant="success">Terbuka</Badge>
                        <ConfirmDialog
                          destructive
                          title={`Tutup tiket ${account.accountLabel}?`}
                          description="Channel Discord dihapus beserta seluruh isinya (termasuk data login yang dikirim pelanggan). Tindakan ini tidak bisa dibatalkan."
                          confirmLabel="Tutup tiket"
                          onConfirm={closeTicketAction.bind(null, account.orderAccountId)}
                          trigger={
                            <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Tutup tiket ${account.accountLabel}`}>
                              <XCircleIcon />
                            </Button>
                          }
                        />
                      </>
                    ) : canOpen && hasOrderDiscord ? (
                      <OpenTicketDialog account={account} />
                    ) : canOpen ? (
                      <Button variant="outline-primary" size="sm" disabled title="Isi Discord User ID order dulu">
                        <MessageSquarePlusIcon /> Buat tiket
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MentionCheckbox({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <Label htmlFor={id} className="font-normal">
        Mention pelanggan (kirim notifikasi)
      </Label>
    </div>
  );
}

function MessageField({
  id,
  value,
  onChange,
  label,
  placeholder,
  max = TICKET_MESSAGE_MAX,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  max?: number;
}) {
  return (
    <FormField label={label} htmlFor={id} hint={`${value.length}/${max}. Jangan menulis password atau data login.`}>
      <Textarea id={id} value={value} maxLength={max} rows={5} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </FormField>
  );
}

function OpenTicketDialog({ account }: { account: TicketAccount }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      if (toastResult(await openTicketAction(account.orderAccountId, { message }))) setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setMessage("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline-primary" size="sm">
          <MessageSquarePlusIcon /> {account.ticketClosedAt ? "Buat lagi" : "Buat tiket"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buat tiket {account.accountLabel}</DialogTitle>
          <DialogDescription>
            Channel privat dibuat di kategori tiket. Hanya pelanggan, role admin, dan bot yang bisa melihatnya.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <p className="rounded-control bg-muted px-3 py-2 text-[13px] text-muted-foreground">
            Bot langsung mengirim pesan sambutan yang men-tag pelanggan, berisi kode order dan langkah cek status
            pesanan di website.
          </p>
          <MessageField
            id={`open-${account.orderAccountId}`}
            label="Pesan tambahan (opsional)"
            value={message}
            onChange={setMessage}
            max={OPEN_TICKET_NOTE_MAX}
            placeholder="Mis. Silakan kirim data login akun di channel ini."
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Membuat..." : "Buat tiket"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MessageDialog({ orderId, accounts }: { orderId: number; accounts: TicketAccount[] }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [mention, setMention] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      if (toastResult(await broadcastAction(orderId, { message, mention, orderAccountIds: selected }))) setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setMessage("");
          setMention(true);
          setSelected(accounts.map((a) => a.orderAccountId));
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline-primary" size="sm">
          <SendIcon /> Kirim pesan
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kirim pesan ke tiket</DialogTitle>
          <DialogDescription>Pesan dikirim apa adanya ke channel tiket yang dipilih.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-[13px] font-medium">Tiket tujuan</legend>
            {accounts.map((account) => (
              <div key={account.orderAccountId} className="flex items-center gap-2">
                <Checkbox
                  id={`bc-${account.orderAccountId}`}
                  checked={selected.includes(account.orderAccountId)}
                  onChange={(e) =>
                    setSelected((current) =>
                      e.target.checked ? [...current, account.orderAccountId] : current.filter((id) => id !== account.orderAccountId),
                    )
                  }
                />
                <Label htmlFor={`bc-${account.orderAccountId}`} className="font-normal">
                  {account.accountLabel}
                </Label>
              </div>
            ))}
          </fieldset>
          <MessageField id={`bc-msg-${orderId}`} label="Pesan" value={message} onChange={setMessage} />
          <MentionCheckbox id={`bc-mention-${orderId}`} checked={mention} onChange={setMention} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button onClick={submit} disabled={pending || selected.length === 0 || message.trim() === ""}>
            {pending ? "Mengirim..." : `Kirim ke ${selected.length} tiket`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
