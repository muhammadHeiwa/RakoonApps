"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SeriesPoint } from "@/lib/dashboard";
import {
  formatAxisDay,
  formatAxisMonth,
  formatDateLabel,
  formatMonthLabel,
  formatRupiah,
  formatRupiahCompact,
} from "@/lib/format";

type Period = "day" | "month";

const axisLabel = (period: Period, key: string) => (period === "day" ? formatAxisDay(key) : formatAxisMonth(key));
const fullLabel = (period: Period, key: string) => (period === "day" ? formatDateLabel(key) : formatMonthLabel(key));

/**
 * Grafik batang pendapatan (satu deret, satu sumbu).
 * Warna sesuai design.md: periode berjalan --primary, periode lain --secondary opacity 55%.
 * Jumlah pembayaran hanya di tooltip/tabel (bukan sumbu kedua).
 */
export function RevenueChart({ data, period }: { data: SeriesPoint[]; period: Period }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="h-64 w-full" role="img" aria-label={`Grafik pendapatan per ${period === "day" ? "hari" : "bulan"}. Rincian ada di tabel di bawah.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="key"
              tickFormatter={(key: string) => axisLabel(period, key)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              tickFormatter={(value: number) => formatRupiahCompact(value)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={72}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => <ChartTooltip active={active} payload={payload} period={period} />}
            />
            <Bar dataKey="revenue" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((point) => (
                <Cell
                  key={point.key}
                  fill={point.current ? "var(--primary)" : "var(--secondary)"}
                  fillOpacity={point.current ? 1 : 0.55}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-primary" /> {period === "day" ? "Hari ini" : "Bulan ini"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-secondary/55" /> {period === "day" ? "Hari sebelumnya" : "Bulan sebelumnya"}
        </span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-primary">Lihat tabel</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-control border border-border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{period === "day" ? "Tanggal" : "Bulan"}</th>
                <th className="px-3 py-2 text-right font-medium">Pembayaran</th>
                <th className="px-3 py-2 text-right font-medium">Pendapatan</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((point) => (
                <tr key={point.key} className="border-t border-border">
                  <td className="px-3 py-1.5">{fullLabel(period, point.key)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{point.orders}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatRupiah(point.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

type TooltipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }>; period: Period };

function ChartTooltip({ active, payload, period }: TooltipProps) {
  const point = payload?.[0]?.payload as SeriesPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-control border border-border bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="font-medium">{fullLabel(period, point.key)}</p>
      <p className="tabular-nums">{formatRupiah(point.revenue)}</p>
      <p className="text-xs text-muted-foreground">{point.orders} pembayaran</p>
    </div>
  );
}
