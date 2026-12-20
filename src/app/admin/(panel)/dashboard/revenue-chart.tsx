"use client";

import { Bar, BarChart, BarStack, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
 * Grafik batang bertumpuk: penjualan + tip = total diterima (satu sumbu).
 * Warna sesuai design.md: periode berjalan --primary, periode lain --secondary opacity 55%, tip --accent-mint.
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
            <BarStack radius={[4, 4, 0, 0]}>
              <Bar dataKey="revenue" maxBarSize={24} isAnimationActive={false}>
                {data.map((point) => (
                  <Cell
                    key={point.key}
                    fill={point.current ? "var(--primary)" : "var(--secondary)"}
                    fillOpacity={point.current ? 1 : 0.55}
                  />
                ))}
              </Bar>
              <Bar dataKey="tip" maxBarSize={24} fill="var(--accent-mint)" isAnimationActive={false} />
            </BarStack>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-primary" /> Penjualan {period === "day" ? "hari ini" : "bulan ini"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-secondary/55" /> Penjualan {period === "day" ? "hari sebelumnya" : "bulan sebelumnya"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-accent-mint" /> Tip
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
                <th className="px-3 py-2 text-right font-medium">Penjualan</th>
                <th className="px-3 py-2 text-right font-medium">Tip</th>
                <th className="px-3 py-2 text-right font-medium">Total diterima</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((point) => (
                <tr key={point.key} className="border-t border-border">
                  <td className="px-3 py-1.5">{fullLabel(period, point.key)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{point.orders}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatRupiah(point.revenue)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatRupiah(point.tip)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatRupiah(point.revenue + point.tip)}</td>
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
      <p className="tabular-nums">Penjualan {formatRupiah(point.revenue)}</p>
      <p className="tabular-nums">Tip {formatRupiah(point.tip)}</p>
      <p className="font-medium tabular-nums">Total diterima {formatRupiah(point.revenue + point.tip)}</p>
      <p className="text-xs text-muted-foreground">{point.orders} pembayaran</p>
    </div>
  );
}
