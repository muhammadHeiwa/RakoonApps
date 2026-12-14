"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { ORDER_STATUS_META, ORDER_TRANSITIONS, type OrderStatus } from "@/lib/status";
import { changeOrderStatusAction } from "../actions";

const DESCRIPTIONS: Partial<Record<OrderStatus, string>> = {
  in_progress: "Order mulai dikerjakan.",
  completed: "Order ditandai selesai. Setelah ini order tidak bisa diubah lagi.",
  cancelled: "Order dibatalkan (mis. pembayaran gagal). Setelah ini order tidak bisa diubah lagi.",
};

export function StatusActions({ orderId, status }: { orderId: number; status: OrderStatus }) {
  const targets = ORDER_TRANSITIONS[status];
  if (targets.length === 0) return null;

  return (
    <>
      {targets.map((target) => (
        <ConfirmDialog
          key={target}
          destructive={target === "cancelled"}
          title={`Ubah status menjadi ${ORDER_STATUS_META[target].label}?`}
          description={DESCRIPTIONS[target]}
          confirmLabel={target === "cancelled" ? "Batalkan order" : "Ubah status"}
          onConfirm={() => changeOrderStatusAction(orderId, target)}
          trigger={
            <Button variant={target === "cancelled" ? "outline" : "default"} className={target === "cancelled" ? "text-destructive" : undefined}>
              {target === "in_progress" ? "Mulai kerjakan" : target === "completed" ? "Tandai selesai" : "Batalkan"}
            </Button>
          }
        />
      ))}
    </>
  );
}
