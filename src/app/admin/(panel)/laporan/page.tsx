import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ORDER_STATUSES } from "@/lib/constants";
import { todayJakarta } from "@/lib/format";
import { defaultReportFilter } from "@/lib/report";
import { ORDER_STATUS_META } from "@/lib/status";
import { REPORT_MAX_DAYS } from "@/lib/validation/report";
import { requireOwner } from "@/server/auth/session";

export const metadata: Metadata = { title: "Laporan" };

const SHEETS = [
  "Ringkasan: total pesanan, pesanan lunas, penjualan, tip, total diterima, rata-rata transaksi, pelanggan aktif",
  "Transaksi: satu baris per pesanan",
  "Detail penjualan: satu baris per item berbayar (isi paket tidak ikut)",
  "Pendapatan harian & bulanan: penjualan, tip, dan total diterima per tanggal bayar",
  "Tip: satu baris per pembayaran yang punya tip",
  "Produk terlaris dan Pelanggan",
  "Progres: item harian & mingguan (target, selesai, terlewat, belum dicatat)",
];

/** Form unduh laporan Excel (khusus owner). Form GET biasa: browser langsung mengunduh file. */
export default async function ReportPage() {
  await requireOwner();
  const today = todayJakarta();
  const defaults = defaultReportFilter(today);

  return (
    <>
      <PageHeader title="Laporan" description="Unduh laporan penjualan dalam format Excel (.xlsx)." />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle>Filter laporan</CardTitle>
            <CardDescription>
              Rentang dan status berlaku pada tanggal pesan (maks. {REPORT_MAX_DAYS} hari). Pendapatan dihitung dari tanggal bayar
              dalam rentang yang sama, tanpa pesanan yang dibatalkan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action="/api/reports/xlsx" method="get" className="flex flex-col gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="from">Dari tanggal</Label>
                  <Input id="from" name="from" type="date" defaultValue={defaults.from} max={today} required />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="to">Sampai tanggal</Label>
                  <Input id="to" name="to" type="date" defaultValue={defaults.to} max={today} required />
                </div>
              </div>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-[13px] font-medium">Status pesanan</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {ORDER_STATUSES.map((status) => (
                    <label key={status} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="status"
                        value={status}
                        defaultChecked={defaults.statuses.includes(status)}
                        className="size-4 accent-primary"
                      />
                      {ORDER_STATUS_META[status].label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <Button type="submit">
                  <DownloadIcon /> Unduh Excel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Isi file</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              {SHEETS.map((sheet) => (
                <li key={sheet}>{sheet}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Catatan pesanan, bukti pembayaran, dan data tiket Discord tidak ikut dalam file.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
