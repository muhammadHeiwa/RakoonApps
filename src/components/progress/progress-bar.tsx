/** Bar progres: hijau = done, kuning = missed, sisa = belum dicatat. */
export function ProgressBar({
  done,
  missed,
  total,
  unit = "hari",
}: {
  done: number;
  missed: number;
  total: number;
  /** "hari" (harian) atau "minggu" (mingguan). */
  unit?: string;
}) {
  const pct = (value: number) => (total > 0 ? `${Math.min(100, (value / total) * 100)}%` : "0%");
  return (
    <div className="flex flex-col gap-1">
      <div
        className="flex h-2 overflow-hidden rounded-pill bg-muted"
        role="img"
        aria-label={`${done} selesai, ${missed} terlewat dari ${total} ${unit}`}
      >
        <div className="bg-status-success-fg" style={{ width: pct(done) }} />
        <div className="bg-status-warning-fg" style={{ width: pct(missed) }} />
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {done}/{total} {unit}{missed > 0 ? ` · ${missed} terlewat` : ""}
      </p>
    </div>
  );
}
