import { PencilIcon, SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { listCustomers } from "@/server/services/customer";
import { CustomerUidDialog } from "./customer-uid-dialog";

export const metadata: Metadata = { title: "Pelanggan" };

type SearchParams = Promise<{ q?: string; page?: string }>;

/** Daftar pelanggan (tampil, cari, dan ubah UID game). Data lain diubah lewat form Input order. */
export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 50);
  const page = Math.max(1, Number(params.page) || 1);
  const { rows, total, pageSize } = await listCustomers({ q, page });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const pageHref = (next: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (next > 1) search.set("page", String(next));
    const query = search.toString();
    return `/admin/master/customers${query ? `?${query}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Pelanggan"
        description={`${total} pelanggan. Jumlah pesanan dan total belanja tidak menghitung pesanan yang dibatalkan.`}
      />

      <form className="mb-4 flex justify-end gap-2" action="/admin/master/customers">
        <Input name="q" defaultValue={q} placeholder="Nama, UID game, atau TikTok" className="w-64" aria-label="Cari pelanggan" />
        <Button type="submit" variant="outline" size="icon" aria-label="Cari">
          <SearchIcon />
        </Button>
      </form>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>UID game</TableHead>
              <TableHead>TikTok</TableHead>
              <TableHead>Discord utama</TableHead>
              <TableHead className="text-right">Pesanan</TableHead>
              <TableHead className="text-right">Total belanja</TableHead>
              <TableHead>Pesanan terakhir</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  {q ? "Tidak ada pelanggan yang cocok." : "Belum ada pelanggan."}
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((customer) => (
              <TableRow key={customer.customerId}>
                <TableCell>
                  <Link
                    href={`/admin/orders?q=${encodeURIComponent(customer.gameUid ?? customer.customerName)}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {customer.customerName}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    {customer.gameUid ?? <span className="text-muted-foreground">Belum diisi</span>}
                    <CustomerUidDialog
                      customer={customer}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Ubah UID game ${customer.customerName}`}>
                          <PencilIcon />
                        </Button>
                      }
                    />
                  </span>
                </TableCell>
                <TableCell>
                  {customer.tiktokUsername ? `@${customer.tiktokUsername}` : <span className="text-muted-foreground">-</span>}
                </TableCell>
                <TableCell>{customer.discordUsername ?? <span className="text-muted-foreground">-</span>}</TableCell>
                <TableCell className="text-right tabular-nums">{customer.orderCount}</TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(customer.totalSpent)}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {customer.lastOrderDate ? formatDateTimeLabel(customer.lastOrderDate) : "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {pageCount > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" asChild>
            <Link href={pageHref(page - 1)} aria-disabled={page <= 1} className={page <= 1 ? "pointer-events-none opacity-50" : undefined}>
              Sebelumnya
            </Link>
          </Button>
          <span className="text-muted-foreground">
            Halaman {page} dari {pageCount}
          </span>
          <Button variant="outline" size="sm" asChild>
            <Link
              href={pageHref(page + 1)}
              aria-disabled={page >= pageCount}
              className={page >= pageCount ? "pointer-events-none opacity-50" : undefined}
            >
              Berikutnya
            </Link>
          </Button>
        </div>
      ) : null}
    </>
  );
}
