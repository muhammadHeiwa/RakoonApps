import { StarIcon } from "lucide-react";
import { RATINGS } from "@/lib/testimonial";
import { cn } from "@/lib/utils";

/** Rating 1-5 bintang, hanya tampil. */
export function StarRating({ rating, className }: { rating: number; className?: string }) {
  return (
    <span role="img" aria-label={`${rating} dari 5 bintang`} className={cn("inline-flex gap-0.5", className)}>
      {RATINGS.map((value) => (
        <StarIcon
          key={value}
          aria-hidden
          className={cn("size-4", value <= rating ? "fill-primary text-primary" : "text-muted-foreground/50")}
        />
      ))}
    </span>
  );
}
