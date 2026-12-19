import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { StarRating } from "@/components/star-rating";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TESTIMONIAL_STAGES } from "@/lib/constants";
import { formatDateTimeLabel } from "@/lib/format";
import { ANONYMOUS_NAME, RATINGS, TESTIMONIAL_STAGE_LABELS } from "@/lib/testimonial";
import { requireAdmin } from "@/server/auth/session";
import { listTestimonials } from "@/server/services/testimonial";
import { TestimonialActions } from "./testimonial-actions";

export const metadata: Metadata = { title: "Testimoni" };

type SearchParams = Promise<{ stage?: string; rating?: string; published?: string; page?: string }>;

export default async function TestimonialsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const stage = TESTIMONIAL_STAGES.find((value) => value === params.stage);
  const rating = RATINGS.find((value) => String(value) === params.rating);
  const published = params.published === "1" ? true : params.published === "0" ? false : undefined;
  const page = Math.max(1, Number(params.page) || 1);
  const { rows, total, pageSize } = await listTestimonials({ stage, rating, published, page });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const filtered = Boolean(stage || rating || published !== undefined);

  const pageHref = (next: number) => {
    const search = new URLSearchParams();
    if (stage) search.set("stage", stage);
    if (rating) search.set("rating", String(rating));
    if (published !== undefined) search.set("published", published ? "1" : "0");
    if (next > 1) search.set("page", String(next));
    const query = search.toString();
    return `/admin/testimoni${query ? `?${query}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Testimoni"
        description={`${total} testimoni. Yang ditampilkan muncul di halaman pricelist, maksimal 6 terbaru.`}
      />

      <form className="mb-4 flex flex-wrap items-center gap-2" action="/admin/testimoni">
        <NativeSelect name="stage" defaultValue={stage ?? ""} aria-label="Filter stage" className="w-auto">
          <option value="">Semua stage</option>
          {TESTIMONIAL_STAGES.map((value) => (
            <option key={value} value={value}>
              {TESTIMONIAL_STAGE_LABELS[value]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="rating" defaultValue={rating ?? ""} aria-label="Filter rating" className="w-auto">
          <option value="">Semua rating</option>
          {RATINGS.toReversed().map((value) => (
            <option key={value} value={value}>
              {value} bintang
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="published" defaultValue={params.published ?? ""} aria-label="Filter status tampil" className="w-auto">
          <option value="">Semua status</option>
          <option value="1">Tampil</option>
          <option value="0">Belum tampil</option>
        </NativeSelect>
        <Button type="submit" variant="outline">
          Terapkan
        </Button>
        {filtered ? (
          <Button variant="ghost" asChild>
            <Link href="/admin/testimoni">Hapus filter</Link>
          </Button>
        ) : null}
      </form>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Stage</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Komentar</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  {filtered ? "Tidak ada testimoni yang cocok." : "Belum ada testimoni."}
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((row) => (
              <TableRow key={row.testimonialId}>
                <TableCell>
                  <Link href={`/admin/orders/${row.orderId}`} className="font-medium text-primary hover:underline">
                    {row.orderCode}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap">{TESTIMONIAL_STAGE_LABELS[row.stage]}</TableCell>
                <TableCell>
                  <StarRating rating={row.rating} />
                </TableCell>
                <TableCell className="min-w-40 max-w-sm break-words whitespace-pre-line">
                  {row.comment ?? <span className="text-muted-foreground">-</span>}
                </TableCell>
                <TableCell className="max-w-32 break-words">
                  {row.displayName ?? <span className="text-muted-foreground">{ANONYMOUS_NAME}</span>}
                </TableCell>
                <TableCell className="min-w-32 text-muted-foreground">{formatDateTimeLabel(row.createdAt)}</TableCell>
                <TableCell>
                  <Badge variant={row.isPublished ? "success" : "neutral"}>
                    {row.isPublished ? "Tampil" : "Belum tampil"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <TestimonialActions
                    testimonialId={row.testimonialId}
                    orderCode={row.orderCode}
                    published={row.isPublished === 1}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {pageCount > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          {page > 1 ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={pageHref(page - 1)}>Sebelumnya</Link>
            </Button>
          ) : null}
          <span className="text-muted-foreground">
            Halaman {page} dari {pageCount}
          </span>
          {page < pageCount ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={pageHref(page + 1)}>Berikutnya</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
