import type { Metadata } from "next";
import Link from "next/link";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DAILY_DAYS, MONTHLY_MONTHS } from "@/lib/dashboard";
import { formatDateLabel, formatDateTimeLabel, formatRating, formatRupiah } from "@/lib/format";
import { TESTIMONIAL_STAGES } from "@/lib/constants";
import { TESTIMONIAL_STAGE_LABELS } from "@/lib/testimonial";
import { requireOwner } from "@/server/auth/session";
import { getDashboard } from "@/server/services/dashboard";
import { RevenueChart } from "./revenue-chart";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  await requireOwner();
  const data = await getDashboard();
  const { stats } = data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Data per ${formatDateLabel(data.today)}. Penjualan (tanpa tip) dan tip dihitung per tanggal bayar, order dibatalkan tidak dihitung.`}
      />

      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        <StatTile label="Penjualan hari ini" value={formatRupiah(stats.revenueToday)} />
        <StatTile
          label="Penjualan bulan ini"
          value={formatRupiah(stats.revenueThisMonth)}
          hint={`${stats.paymentsThisMonth} pembayaran`}
        />
        <StatTile label="Tip bulan ini" value={formatRupiah(stats.tipThisMonth)} />
        <StatTile
          label="Total diterima bulan ini"
          value={formatRupiah(stats.revenueThisMonth + stats.tipThisMonth)}
          hint="Penjualan + tip"
        />
        <StatTile label="Order bulan ini" value={String(stats.ordersThisMonth)} hint="Tidak termasuk yang dibatalkan" />
        <StatTile label="Sedang berjalan" value={String(stats.ongoing)} hint="Lunas atau dikerjakan" />
        <StatTile
          label="Menunggu bayar"
          value={String(stats.pendingPayment)}
          href="/admin/orders?status=pending_payment"
        />
        {TESTIMONIAL_STAGES.map((stage) => {
          const { average, total } = stats.testimonials[stage];
          return (
            <StatTile
              key={stage}
              label={`Rating ${TESTIMONIAL_STAGE_LABELS[stage].toLowerCase()} bulan ini`}
              value={average === null ? "-" : `${formatRating(average)} / 5`}
              hint={`${total} testimoni`}
              href={`/admin/testimoni?stage=${stage}`}
            />
          );
        })}
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pendapatan harian</CardTitle>
            <p className="text-sm text-muted-foreground">{DAILY_DAYS} hari terakhir</p>
          </CardHeader>
          <CardContent>
            <RevenueChart data={data.daily} period="day" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Pendapatan bulanan</CardTitle>
            <p className="text-sm text-muted-foreground">{MONTHLY_MONTHS} bulan terakhir</p>
          </CardHeader>
          <CardContent>
            <RevenueChart data={data.monthly} period="month" />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Pesanan terbaru</CardTitle>
            <Link href="/admin/orders" className="text-sm text-primary hover:underline">
              Semua pesanan
            </Link>
          </CardHeader>
          <CardContent className="px-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                      Belum ada pesanan.
                    </TableCell>
                  </TableRow>
                ) : null}
                {data.recentOrders.map((order) => (
                  <TableRow key={order.orderId}>
                    <TableCell>
                      <Link href={`/admin/orders/${order.orderId}`} className="font-medium text-primary hover:underline">
                        {order.orderCode}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {order.customerName} · {formatDateTimeLabel(order.orderDate)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={order.orderStatus} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(order.totalPrice)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Produk terlaris</CardTitle>
            <p className="text-sm text-muted-foreground">
              {DAILY_DAYS} hari terakhir, dari order yang tidak dibatalkan. Isi paket tidak dihitung terpisah.
            </p>
          </CardHeader>
          <CardContent className="px-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">#</TableHead>
                  <TableHead>Produk</TableHead>
                  <TableHead className="text-right">Dipesan</TableHead>
                  <TableHead className="text-right">Pendapatan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.bestSellers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                      Belum ada penjualan dalam {DAILY_DAYS} hari terakhir.
                    </TableCell>
                  </TableRow>
                ) : null}
                {data.bestSellers.map((product, index) => (
                  <TableRow key={product.productId}>
                    <TableCell className="text-muted-foreground tabular-nums">{index + 1}</TableCell>
                    <TableCell>
                      <p className="font-medium">{product.productName}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Total {product.totalQty} {product.unit === "day" ? "hari" : "item"}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{product.timesOrdered}x</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(product.revenue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function StatTile({ label, value, hint, href }: { label: string; value: string; hint?: string; href?: string }) {
  const body = (
    <>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-2xl font-extrabold tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </>
  );
  return (
    <Card className="p-4">
      {href ? (
        <Link href={href} className="block rounded-control hover:opacity-80">
          {body}
        </Link>
      ) : (
        body
      )}
    </Card>
  );
}
