"use client";

import { StarIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { TestimonialStage } from "@/lib/constants";
import {
  ANONYMOUS_NAME,
  dismissTestimonial,
  isTestimonialDismissed,
  RATINGS,
  TESTIMONIAL_COMMENT_MAX,
  TESTIMONIAL_NAME_MAX,
} from "@/lib/testimonial";
import { cn } from "@/lib/utils";

const COPY: Record<TestimonialStage, { title: string; description: string }> = {
  paid: {
    title: "Terima kasih, pembayaran sudah kami terima!",
    description: "Bagaimana proses order dan pelayanan admin kami?",
  },
  completed: {
    title: "Pesananmu sudah selesai!",
    description: "Bagaimana hasil joki kami?",
  },
};

/** Modal testimoni. Server sudah memastikan stage ini berlaku dan belum pernah dikirim. */
export function TestimonialDialog({
  orderCode,
  gameUid,
  stage,
}: {
  orderCode: string;
  gameUid: string;
  stage: TestimonialStage;
}) {
  const [open, setOpen] = useState(() => !isTestimonialDismissed(orderCode, stage));
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  /** Tombol "Nanti saja", tombol X, dan Escape sama-sama menunda 24 jam. */
  const later = () => {
    dismissTestimonial(orderCode, stage);
    setOpen(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!rating) return setError("Pilih rating 1 sampai 5 bintang.");
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderCode, gameUid, stage, rating, comment, displayName }),
      });
      if (response.ok) {
        toast.success("Terima kasih atas testimoninya!");
        setOpen(false);
        return;
      }
      const body: { error?: string } = await response.json().catch(() => ({}));
      const message = body.error ?? "Testimoni gagal dikirim. Coba lagi.";
      if (response.status === 409) {
        toast.info(message);
        setOpen(false);
        return;
      }
      setError(message);
    } catch {
      setError("Tidak bisa terhubung ke server. Coba lagi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : later())}>
      {/* Klik di luar tidak menutup, supaya komentar yang sedang ditulis tidak hilang. */}
      <DialogContent onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="pr-8">{COPY[stage].title}</DialogTitle>
          <DialogDescription>{COPY[stage].description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <RatingInput value={rating} onChange={setRating} />
          <FormField label="Komentar (opsional)" htmlFor="testimonial-comment">
            <Textarea
              id="testimonial-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={TESTIMONIAL_COMMENT_MAX}
              rows={4}
              aria-describedby="testimonial-comment-hint"
            />
            <p id="testimonial-comment-hint" className="flex justify-between gap-3 text-[13px] text-muted-foreground">
              <span>Jangan tulis email, password, atau data login akun.</span>
              <span className="tabular-nums">
                {comment.length}/{TESTIMONIAL_COMMENT_MAX}
              </span>
            </p>
          </FormField>
          <FormField
            label="Nama tampilan (opsional)"
            htmlFor="testimonial-name"
            hint={`Testimoni bisa kami tampilkan di halaman pricelist. Kosong = "${ANONYMOUS_NAME}".`}
          >
            <Input
              id="testimonial-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={TESTIMONIAL_NAME_MAX}
              autoComplete="off"
              className="h-11"
            />
          </FormField>
          {error ? (
            <p className="rounded-control bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={later} disabled={pending}>
              Nanti saja
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Mengirim..." : "Kirim"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Radio bawaan browser, jadi tombol panah dan pembaca layar langsung berfungsi. */
function RatingInput({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-[13px] font-medium">Rating</legend>
      <div className="flex">
        {RATINGS.map((rating) => (
          <label
            key={rating}
            className="flex size-11 cursor-pointer items-center justify-center rounded-control has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name="testimonial-rating"
              value={rating}
              checked={value === rating}
              onChange={() => onChange(rating)}
              aria-label={`${rating} bintang`}
              required
              className="sr-only"
            />
            <StarIcon
              aria-hidden
              className={cn("size-8", rating <= value ? "fill-primary text-primary" : "text-muted-foreground/60")}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
