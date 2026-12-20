import { ArrowLeftIcon, CalendarDaysIcon, ExternalLinkIcon, ListChecksIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DetailStatusBadge, OrderStatusBadge } from "@/components/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { needsStartDate } from "@/lib/catalog";
import { formatDateLabel, formatDateTimeLabel, formatRupiah } from "@/lib/format";
import { isFinalStatus, PAYMENT_METHOD_LABELS } from "@/lib/status";
import { transferTotal } from "@/lib/tip";
import { requireAdmin } from "@/server/auth/session";
import { getDiscordConfig, isDiscordConfigured } from "@/server/discord/client";
import { getOrderDetail, type OrderDetail } from "@/server/services/order";
import { getCatalog } from "@/server/services/pricelist";
import { deleteAccountAction, removeItemAction } from "../actions";
import { AccountDialog } from "./account-dialog";
import { AddItemDialog } from "./add-item-dialog";
import { InfoDialog } from "./info-dialog";
import { ItemEditDialog } from "./item-edit-dialog";
import { PaymentForm } from "./payment-form";
import { PaymentReview } from "./payment-review";
import { StatusActions } from "./status-actions";
import { TicketCard } from "./ticket-card";

export const metadata: Metadata = { title: "Detail order" };

type Detail = OrderDetail["details"][number];

export default async function OrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  await requireAdmin();
  const orderId = Number((await params).orderId);
  if (!Number.isInteger(orderId) || orderId <= 0) notFound();
  const order = await getOrderDetail(orderId);
  if (!order) notFound();

  const pending = order.orderStatus === "pending_payment";
  const final = isFinalStatus(order.orderStatus);
  const products = pending ? await getCatalog(order.gameId) : [];
  const pendingProof = pending ? order.submissions.find((s) => s.status === "pending") : undefined;
  const rejectedProofs = order.submissions.filter((s) => s.status === "rejected");
  const childrenOf = (detailId: number) => order.details.filter((d) => d.parentDetailId === detailId);

  return (
    <>
      <Link href="/admin/orders" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Pesanan
      </Link>
      <PageHeader
        title={order.orderCode}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.orderStatus} />
            {order.gameName} · dibuat {formatDateTimeLabel(order.orderDate)} {order.adminName ? `oleh ${order.adminName}` : "oleh pelanggan (self order)"}
          </span>
        }
        actions={<StatusActions orderId={order.orderId} status={order.orderStatus} />}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {order.accounts.map((account) => {
            const lines = order.details.filter((d) => d.orderAccountId === account.orderAccountId && d.parentDetailId === null);
            return (
              <Card key={account.orderAccountId}>
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>{account.accountLabel}</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      UID {account.gameUid ?? "-"} · Server {account.gameServer ?? "-"}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {pending ? (
                      <AddItemDialog
                        orderId={order.orderId}
                        orderAccountId={account.orderAccountId}
                        accountLabel={account.accountLabel}
                        products={products}
                      />
                    ) : null}
                    {!final ? (
                      <AccountDialog
                        orderId={order.orderId}
                        account={account}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${account.accountLabel}`}>
                            <PencilIcon />
                          </Button>
                        }
                      />
                    ) : null}
                    {pending && order.accounts.length > 1 ? (
                      <ConfirmDialog
                        destructive
                        title={`Hapus ${account.accountLabel}?`}
                        description="Akun dan semua itemnya dihapus dari order. Total dihitung ulang."
                        confirmLabel="Hapus"
                        onConfirm={deleteAccountAction.bind(null, account.orderAccountId)}
                        trigger={
                          <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Hapus ${account.accountLabel}`}>
                            <Trash2Icon />
                          </Button>
                        }
                      />
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="px-2">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Harga</TableHead>
                        <TableHead className="text-right">Subtotal</TableHead>
                        <TableHead>Periode</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>
                          <span className="sr-only">Aksi</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                            Belum ada item untuk akun ini.
                          </TableCell>
                        </TableRow>
                      ) : null}
                      {lines.flatMap((line) => [
                        <ItemRow key={line.orderDetailId} line={line} final={final} removable={pending} />,
                        ...childrenOf(line.orderDetailId).map((child) => (
                          <ItemRow key={child.orderDetailId} line={child} final={final} removable={false} isChild />
                        )),
                      ])}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            );
          })}
          {!final ? (
            <div>
              <AccountDialog
                orderId={order.orderId}
                trigger={
                  <Button variant="outline-primary" size="sm">
                    <PlusIcon /> Tambah akun
                  </Button>
                }
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="font-heading text-2xl font-extrabold tabular-nums">{formatRupiah(order.totalPrice)}</span>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                <dt className="text-muted-foreground">Pelanggan</dt>
                <dd>{order.customerName}</dd>
                <dt className="text-muted-foreground">UID game</dt>
                <dd className="min-w-0 break-all">{order.customerUid ?? <span className="text-muted-foreground">Belum diisi</span>}</dd>
                <dt className="text-muted-foreground">TikTok</dt>
                <dd className="min-w-0 break-all">
                  {order.tiktokUsername ? `@${order.tiktokUsername}` : <span className="text-muted-foreground">Belum diisi</span>}
                </dd>
                <dt className="text-muted-foreground">Discord</dt>
                <dd className="min-w-0">
                  {order.discordUserId || order.discordUsername ? (
                    <>
                      {order.discordUsername ?? "(tanpa username)"}
                      <span className="block font-mono text-xs text-muted-foreground">{order.discordUserId ?? "User ID belum diisi"}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Belum diisi</span>
                  )}
                </dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Estimasi & catatan</CardTitle>
              {!final ? (
                <InfoDialog
                  orderId={order.orderId}
                  estimatedCompletion={order.estimatedCompletion}
                  notes={order.notes}
                  discordUserId={order.discordUserId}
                  discordUsername={order.discordUsername}
                  discordLocked={order.accounts.some((a) => a.discordTicketId !== null && a.ticketClosedAt === null)}
                />
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <p>
                <span className="text-muted-foreground">Estimasi selesai: </span>
                {order.estimatedCompletion ? formatDateTimeLabel(order.estimatedCompletion) : "-"}
              </p>
              <p className="whitespace-pre-wrap text-muted-foreground">{order.notes ?? "Tidak ada catatan."}</p>
            </CardContent>
          </Card>

          <TicketCard
            orderId={order.orderId}
            accounts={order.accounts}
            guildId={isDiscordConfigured() ? getDiscordConfig().guildId : null}
            hasOrderDiscord={order.discordUserId !== null}
            canOpen={!final}
          />

          <Card>
            <CardHeader>
              <CardTitle>Pembayaran</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {order.payment ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                  <dt className="text-muted-foreground">Metode</dt>
                  <dd>{PAYMENT_METHOD_LABELS[order.payment.paymentMethod]}</dd>
                  <dt className="text-muted-foreground">Total pesanan</dt>
                  <dd className="tabular-nums">{formatRupiah(order.payment.amount)}</dd>
                  <dt className="text-muted-foreground">Tip</dt>
                  <dd className="tabular-nums">{formatRupiah(order.payment.tipAmount)}</dd>
                  <dt className="text-muted-foreground">Total dibayar</dt>
                  <dd className="font-semibold tabular-nums">{formatRupiah(transferTotal(order.payment.amount, order.payment.tipAmount))}</dd>
                  <dt className="text-muted-foreground">Tanggal</dt>
                  <dd>{formatDateTimeLabel(order.payment.paymentDate)}</dd>
                  <dt className="text-muted-foreground">Dicatat oleh</dt>
                  <dd>{order.payment.uploadedByName ?? "-"}</dd>
                  <dt className="text-muted-foreground">Bukti</dt>
                  <dd>
                    {order.payment.proofPath ? (
                      <a
                        href={`/api/proofs/${order.payment.paymentId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Lihat bukti <ExternalLinkIcon className="size-3.5" />
                      </a>
                    ) : order.payment.proofDeletedAt ? (
                      `Dihapus ${formatDateTimeLabel(order.payment.proofDeletedAt)} (retensi 40 hari)`
                    ) : (
                      "-"
                    )}
                  </dd>
                </dl>
              ) : pendingProof ? (
                <PaymentReview submission={pendingProof} totalPrice={order.totalPrice} />
              ) : pending ? (
                <PaymentForm orderId={order.orderId} totalPrice={order.totalPrice} />
              ) : (
                <p className="text-muted-foreground">Tidak ada pembayaran.</p>
              )}
              {rejectedProofs.length > 0 ? (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-1 font-medium">Bukti yang ditolak</p>
                  <ul className="flex flex-col gap-2">
                    {rejectedProofs.map((proof) => (
                      <li key={proof.submissionId} className="text-muted-foreground">
                        {formatDateTimeLabel(proof.submittedAt)} · {formatRupiah(proof.amount)}
                        {proof.hasProof ? (
                          <>
                            {" · "}
                            <a
                              href={`/api/proofs/submissions/${proof.submissionId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline"
                            >
                              Lihat bukti
                            </a>
                          </>
                        ) : null}
                        <span className="block break-words">
                          {proof.rejectReason}
                          {proof.reviewedByName ? ` (${proof.reviewedByName})` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function ItemRow({ line, final, removable, isChild = false }: { line: Detail; final: boolean; removable: boolean; isChild?: boolean }) {
  const unit = line.unit === "day" ? "hari" : line.progressTracking === "weekly" ? "minggu" : "item";
  return (
    <TableRow className={isChild ? "text-muted-foreground" : undefined}>
      <TableCell className={isChild ? "pl-8" : "font-medium"}>
        {isChild ? "└ " : ""}
        {line.productName}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap tabular-nums">
        {line.qty} {unit}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap tabular-nums">{isChild ? "-" : formatRupiah(line.unitPrice)}</TableCell>
      <TableCell className="text-right whitespace-nowrap tabular-nums">{isChild ? "-" : formatRupiah(line.subtotal)}</TableCell>
      <TableCell className="whitespace-nowrap text-xs">
        {line.startDate ? formatDateLabel(line.startDate) : "-"}
        {line.endDate ? ` – ${formatDateLabel(line.endDate)}` : ""}
      </TableCell>
      <TableCell>
        <DetailStatusBadge status={line.detailStatus} />
      </TableCell>
      <TableCell>
        <div className="flex justify-end gap-1">
          {line.progressTracking !== "none" && line.startDate ? (
            <Button
              asChild
              variant="ghost"
              size="icon-sm"
              aria-label={`Log progres ${line.productName}`}
              title={line.progressTracking === "weekly" ? "Progres mingguan" : "Log progres harian"}
            >
              <Link href={`/admin/progress/${line.orderDetailId}`}>
                {line.progressTracking === "weekly" ? <ListChecksIcon /> : <CalendarDaysIcon />}
              </Link>
            </Button>
          ) : null}
          {!final ? (
            <ItemEditDialog
              orderDetailId={line.orderDetailId}
              productName={line.productName}
              detailStatus={line.detailStatus}
              startDate={line.startDate}
              showStartDate={needsStartDate(line)}
            />
          ) : null}
          {removable ? (
            <ConfirmDialog
              destructive
              title="Hapus item?"
              description={`${line.productName} dihapus dari order${line.serviceType === "package" ? " beserta isi paketnya" : ""}. Total dihitung ulang.`}
              confirmLabel="Hapus"
              onConfirm={removeItemAction.bind(null, line.orderDetailId)}
              trigger={
                <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Hapus ${line.productName}`}>
                  <Trash2Icon />
                </Button>
              }
            />
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  );
}
