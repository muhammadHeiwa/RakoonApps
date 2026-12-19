"use client";

import { EyeIcon, EyeOffIcon, Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { deleteTestimonialAction, setTestimonialPublishedAction } from "./actions";

export function TestimonialActions({
  testimonialId,
  orderCode,
  published,
}: {
  testimonialId: number;
  orderCode: string;
  published: boolean;
}) {
  const [pending, startTransition] = useTransition();

  const toggleLabel = published ? "Sembunyikan dari pricelist" : "Tampilkan di pricelist";
  const toggle = () =>
    startTransition(async () => {
      const result = await setTestimonialPublishedAction(testimonialId, !published);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="outline"
        size="icon"
        onClick={toggle}
        disabled={pending}
        title={toggleLabel}
        aria-label={`${toggleLabel}: testimoni ${orderCode}`}
      >
        {published ? <EyeOffIcon /> : <EyeIcon />}
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="icon" className="text-destructive" aria-label={`Hapus testimoni ${orderCode}`}>
            <Trash2Icon />
          </Button>
        }
        title="Hapus testimoni?"
        description={`Testimoni untuk ${orderCode} dihapus permanen. Pelanggan bisa mengirim testimoni baru selama status pesanannya masih sesuai.`}
        confirmLabel="Hapus"
        destructive
        onConfirm={() => deleteTestimonialAction(testimonialId)}
      />
    </div>
  );
}
