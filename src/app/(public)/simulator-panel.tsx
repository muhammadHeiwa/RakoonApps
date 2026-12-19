"use client";

import { CopyIcon, MessageCircleIcon, MinusIcon, PlusIcon, ShoppingCartIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buildSummaryText, centsToRupiah, qtyRange, unitLabel, type SimProduct, type SimResult } from "@/lib/simulator";
import { ADMIN_CONTACT } from "@/lib/site-links";

export function SimulatorPanel({
  gameName,
  result,
  onQtyChange,
  onRemove,
  onClear,
  onCheckout,
}: {
  gameName: string;
  result: SimResult;
  onQtyChange: (product: SimProduct, qty: number) => void;
  onRemove: (productId: number) => void;
  onClear: () => void;
  onCheckout: () => void;
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText(gameName, result));
      toast.success("Ringkasan disalin. Tempel di tiket Discord atau chat admin.");
    } catch {
      toast.error("Gagal menyalin. Salin rincian secara manual.");
    }
  };

  /** Discord tidak mendukung pesan terisi otomatis lewat link, jadi pesanan disalin dulu lalu chat admin dibuka. */
  const orderViaDiscord = async () => {
    try {
      await navigator.clipboard.writeText(`Halo admin, saya mau pesan:\n\n${buildSummaryText(gameName, result)}`);
    } catch {
      toast.error("Gagal menyalin pesanan. Salin rincian secara manual, lalu buka chat admin.");
      return;
    }
    toast.success("Pesanan disalin. Tempel di chat admin Discord.");
    window.open(ADMIN_CONTACT.href, "_blank", "noopener,noreferrer");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Simulasi harga</CardTitle>
        <p className="text-[13px] text-muted-foreground">Pilih produk, lalu pesan dan bayar langsung lewat QR.</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {result.rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Tekan &ldquo;Simulasi&rdquo; pada produk untuk menghitung perkiraan harga.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {result.rows.map(({ product, qty, subtotalCents }) => (
              <li key={product.productId} className="flex flex-col gap-2 py-3 first:pt-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{product.productName}</p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-mt-1 -mr-2 size-11 text-muted-foreground"
                    aria-label={`Hapus ${product.productName}`}
                    onClick={() => onRemove(product.productId)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <QtyStepper product={product} qty={qty} onChange={(next) => onQtyChange(product, next)} />
                  <span className="text-sm tabular-nums">
                    {subtotalCents === null ? (
                      <span className="text-muted-foreground">Menyesuaikan</span>
                    ) : (
                      centsToRupiah(subtotalCents)
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-border pt-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Perkiraan total</span>
            <span className="font-heading text-2xl font-extrabold tabular-nums">{centsToRupiah(result.totalCents)}</span>
          </div>
          {result.manualCount > 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">
              + {result.manualCount} item harga menyesuaikan (dikonfirmasi admin)
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <Button size="lg" onClick={onCheckout} disabled={result.rows.length === 0 || result.manualCount > 0}>
            <ShoppingCartIcon /> Pesan sekarang
          </Button>
          {result.manualCount > 0 ? (
            <p className="text-xs text-muted-foreground">
              Ada produk dengan harga menyesuaikan. Pesan lewat Discord supaya admin menentukan harganya, atau hapus produk itu untuk memesan langsung.
            </p>
          ) : null}
          <Button variant="outline" size="lg" onClick={orderViaDiscord} disabled={result.rows.length === 0}>
            <MessageCircleIcon /> Pesan lewat Discord
          </Button>
          {result.rows.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Daftar pesanan disalin otomatis, tinggal tempel di chat. Discord tidak terbuka?{" "}
              <a
                href={ADMIN_CONTACT.href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                Buka chat admin
              </a>
            </p>
          ) : null}
          <Button variant="outline" size="lg" onClick={copy} disabled={result.rows.length === 0}>
            <CopyIcon /> Salin ringkasan
          </Button>
          <Button variant="outline" size="lg" onClick={onClear} disabled={result.rows.length === 0}>
            Kosongkan
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Qty dengan tombol -/+ (44px) dan input yang divalidasi saat selesai diketik. */
export function QtyStepper({ product, qty, onChange }: { product: SimProduct; qty: number; onChange: (qty: number) => void }) {
  const { min, max } = qtyRange(product);
  const [draft, setDraft] = useState<string | null>(null);
  const unit = unitLabel(product.unit);

  if (min === max) {
    return (
      <span className="text-sm text-muted-foreground">
        {qty} {unit}
      </span>
    );
  }

  const commit = () => {
    if (draft !== null) onChange(Number(draft));
    setDraft(null);
  };

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        className="size-11"
        aria-label="Kurangi"
        disabled={qty <= min}
        onClick={() => onChange(qty - 1)}
      >
        <MinusIcon />
      </Button>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? String(qty)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        className="h-11 w-16 text-center tabular-nums"
        aria-label={`Jumlah ${unit} ${product.productName}${min > 1 ? `, minimal ${min}` : ""}`}
      />
      <Button
        variant="outline"
        size="icon"
        className="size-11"
        aria-label="Tambah"
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
      >
        <PlusIcon />
      </Button>
      <span className="ml-1 text-xs text-muted-foreground">{unit}</span>
    </div>
  );
}
