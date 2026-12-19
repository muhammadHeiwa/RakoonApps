"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CopyIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GAME_UID_INPUT_MAX } from "@/lib/game-uid";
import { centsToRupiah, unitLabel, type SimResult } from "@/lib/simulator";
import { GAME_SERVERS } from "@/lib/status";
import { selfOrderContactSchema } from "@/lib/validation/order";
import { createSelfOrderAction } from "./order-actions";
import { PaymentPanel } from "./payment-panel";

type Created = { orderCode: string; totalPrice: string; gameUid: string };

/** Self order: isi data -> order dibuat -> bayar lewat QR dan kirim bukti. */
export function CheckoutDialog({
  gameId,
  gameName,
  result,
  onClose,
}: {
  gameId: number;
  gameName: string;
  result: SimResult;
  /** `ordered` true bila order sudah dibuat (simulasi boleh dikosongkan). */
  onClose: (ordered: boolean) => void;
}) {
  const [created, setCreated] = useState<Created | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(selfOrderContactSchema),
    defaultValues: { gameUid: "", customerName: "", gameServer: "", discordUsername: "", discordUserId: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    const response = await createSelfOrderAction({
      ...values,
      gameId,
      expectedTotalCents: result.totalCents,
      items: result.rows.map(({ product, qty }) => ({ productId: product.productId, qty })),
    });
    if (response.ok && response.data) {
      setCreated({ ...response.data, gameUid: values.gameUid });
    } else if (!response.ok) {
      setError(response.error);
    }
  });

  const copyCode = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.orderCode);
      toast.success("Kode order disalin.");
    } catch {
      toast.error("Gagal menyalin. Catat kodenya secara manual.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose(created !== null)}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto"
        // Kode order jangan hilang karena klik di luar dialog.
        onInteractOutside={(event) => event.preventDefault()}
      >
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Pesanan dibuat</DialogTitle>
              <DialogDescription>
                Simpan kode order ini. Kode dan UID game dipakai untuk membayar nanti dan mengecek progres di Cek pesanan.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2">
              <span className="font-mono font-semibold break-all">{created.orderCode}</span>
              <Button type="button" variant="outline" size="lg" onClick={copyCode}>
                <CopyIcon /> Salin
              </Button>
            </div>
            <PaymentPanel
              orderCode={created.orderCode}
              gameUid={created.gameUid}
              totalPrice={created.totalPrice}
              payment={{ status: "unpaid" }}
              autoCancel
            />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Pesan sekarang</DialogTitle>
              <DialogDescription>{gameName}. Untuk 1 akun game; beberapa akun sekaligus bisa dipesan lewat admin.</DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-1 rounded-control bg-muted px-3 py-2 text-sm">
              {result.rows.map(({ product, qty, subtotalCents }) => (
                <li key={product.productId} className="flex justify-between gap-3">
                  <span className="min-w-0">
                    {product.productName} × {qty} {unitLabel(product.unit)}
                  </span>
                  <span className="shrink-0 tabular-nums">{centsToRupiah(subtotalCents ?? 0)}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 border-t border-border pt-1 font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{centsToRupiah(result.totalCents)}</span>
              </li>
            </ul>
            <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
              <FormField label="UID game" htmlFor="order-uid" error={errors.gameUid?.message} hint="Dipakai juga untuk cek pesanan. Pastikan benar.">
                <Input
                  id="order-uid"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={GAME_UID_INPUT_MAX}
                  placeholder="800123456"
                  aria-invalid={!!errors.gameUid}
                  className="h-11"
                  {...form.register("gameUid")}
                />
              </FormField>
              <FormField label="Server" htmlFor="order-server" error={errors.gameServer?.message}>
                <Input id="order-server" list="order-servers" maxLength={20} className="h-11" {...form.register("gameServer")} />
                <datalist id="order-servers">
                  {GAME_SERVERS.map((server) => (
                    <option key={server} value={server} />
                  ))}
                </datalist>
              </FormField>
              <FormField label="Nama" htmlFor="order-name" error={errors.customerName?.message}>
                <Input
                  id="order-name"
                  maxLength={100}
                  autoComplete="name"
                  aria-invalid={!!errors.customerName}
                  className="h-11"
                  {...form.register("customerName")}
                />
              </FormField>
              <FormField
                label="Username Discord / Tiktok"
                htmlFor="order-discord"
                error={errors.discordUsername?.message}
                hint="Admin menghubungi Anda di sini setelah pembayaran dikonfirmasi."
              >
                <Input
                  id="order-discord"
                  maxLength={40}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="budi.hsr"
                  aria-invalid={!!errors.discordUsername}
                  className="h-11"
                  {...form.register("discordUsername")}
                />
              </FormField>
              <p className="text-sm text-muted-foreground">
                Jangan kirim password akun di sini. Login akun hanya diberikan di tiket Discord setelah pembayaran dikonfirmasi.
              </p>
              {error ? (
                <p className="rounded-control bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg" role="alert">
                  {error}
                </p>
              ) : null}
              <Button type="submit" size="lg" disabled={isSubmitting}>
                {isSubmitting ? "Membuat pesanan..." : "Buat pesanan & bayar"}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
