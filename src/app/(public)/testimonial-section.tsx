import { StarRating } from "@/components/star-rating";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateLabel } from "@/lib/format";
import { ANONYMOUS_NAME, TESTIMONIAL_STAGE_LABELS } from "@/lib/testimonial";
import type { PublicTestimonial } from "@/server/services/testimonial";

/** "Kata mereka": testimoni yang sudah ditampilkan admin. */
export function TestimonialSection({ testimonials }: { testimonials: PublicTestimonial[] }) {
  if (testimonials.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Kata mereka</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-border">
          {testimonials.map((item) => (
            <li key={item.testimonialId} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <StarRating rating={item.rating} />
                <span className="text-xs text-muted-foreground">{TESTIMONIAL_STAGE_LABELS[item.stage]}</span>
              </div>
              {item.comment ? <p className="text-sm break-words whitespace-pre-line">{item.comment}</p> : null}
              <p className="text-xs break-words text-muted-foreground">
                {item.displayName ?? ANONYMOUS_NAME} · {formatDateLabel(item.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
