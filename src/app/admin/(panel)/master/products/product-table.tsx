"use client";

import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowUpDownIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ActiveBadge } from "@/components/active-badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ServiceType } from "@/lib/constants";
import { formatRupiah } from "@/lib/format";
import { SERVICE_TYPE_LABELS } from "@/lib/validation/master";
import { archiveProductAction, deleteProductAction, restoreProductAction, setProductActiveAction } from "./actions";

export type ProductRow = {
  productId: number;
  productName: string;
  categoryPath: string;
  categoryId: number;
  patchVersion: string | null;
  patchActive: number | null;
  serviceType: ServiceType;
  unit: "item" | "day";
  price: string | null;
  isManualPrice: number;
  minQty: number;
  isActive: number;
  archivedAt: string | null;
  packageItemCount: number;
  usedInPackageCount: number;
  orderCount: number;
};

type StatusFilter = "all" | "active" | "inactive" | "archived";

/** Cocokkan status: "Nonaktif" tidak memuat produk yang diarsip; "Diarsip" hanya yang diarsip. */
function matchesStatus(product: ProductRow, status: StatusFilter) {
  switch (status) {
    case "all":
      return true;
    case "active":
      return product.isActive === 1;
    case "inactive":
      return product.isActive === 0 && !product.archivedAt;
    case "archived":
      return product.archivedAt !== null;
  }
}

export function ProductTable({
  products,
  patchVersions,
  showArchived,
}: {
  products: ProductRow[];
  patchVersions: string[];
  /** Produk diarsip ikut dikirim; tampilkan pilihan filter "Diarsip". */
  showArchived: boolean;
}) {
  const [search, setSearch] = useState("");
  const [patch, setPatch] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [status, setStatus] = useState<StatusFilter>(showArchived ? "archived" : "active");
  const [sorting, setSorting] = useState<SortingState>([]);

  const data = useMemo(
    () =>
      products.filter(
        (p) =>
          (patch === "" || (patch === "none" ? p.patchVersion === null : p.patchVersion === patch)) &&
          (serviceType === "" || p.serviceType === serviceType) &&
          matchesStatus(p, status),
      ),
    [products, patch, serviceType, status],
  );

  const columns = useMemo<ColumnDef<ProductRow>[]>(
    () => [
      {
        accessorKey: "productName",
        header: ({ column }) => <SortHeader label="Produk" onClick={() => column.toggleSorting()} />,
        cell: ({ row }) => (
          <div className="min-w-48">
            <Link
              href={`/admin/master/products/${row.original.productId}`}
              className="font-medium text-primary hover:underline"
            >
              {row.original.productName}
            </Link>
            <p className="text-xs text-muted-foreground">{row.original.categoryPath}</p>
          </div>
        ),
      },
      {
        accessorKey: "patchVersion",
        header: "Patch",
        cell: ({ row }) =>
          row.original.patchVersion ? (
            <Badge variant={row.original.patchActive ? "info" : "neutral"}>{row.original.patchVersion}</Badge>
          ) : (
            <span className="text-muted-foreground">-</span>
          ),
      },
      {
        accessorKey: "serviceType",
        header: "Tipe",
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {SERVICE_TYPE_LABELS[row.original.serviceType]}
            {row.original.serviceType === "package" ? (
              <span className="text-muted-foreground"> · {row.original.packageItemCount} isi</span>
            ) : null}
          </span>
        ),
      },
      {
        id: "price",
        accessorFn: (row) => (row.price === null ? -1 : Number(row.price)),
        header: ({ column }) => <SortHeader label="Harga" onClick={() => column.toggleSorting()} />,
        cell: ({ row }) =>
          row.original.isManualPrice ? (
            <Badge variant="warning">Harga manual</Badge>
          ) : (
            <span className="whitespace-nowrap tabular-nums">
              {formatRupiah(row.original.price)}
              <span className="text-muted-foreground"> / {row.original.unit === "day" ? "hari" : "item"}</span>
            </span>
          ),
      },
      {
        accessorKey: "minQty",
        header: "Min",
        cell: ({ row }) => <span className="tabular-nums">{row.original.minQty}</span>,
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) =>
          row.original.archivedAt ? <Badge variant="neutral">Arsip</Badge> : <ActiveBadge active={row.original.isActive === 1} />,
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Aksi</span>,
        cell: ({ row }) => <RowActions product={row.original} />,
      },
    ],
    [],
  );

  // React Compiler tidak dipakai; peringatan ini hanya informasi untuk TanStack Table.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: search },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    globalFilterFn: (row, _columnId, value: string) =>
      `${row.original.productName} ${row.original.categoryPath}`.toLowerCase().includes(value.toLowerCase()),
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2 px-4 pt-4">
        <Input
          placeholder="Cari produk atau kategori..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-64"
          aria-label="Cari produk"
        />
        <NativeSelect value={patch} onChange={(e) => setPatch(e.target.value)} className="w-auto" aria-label="Filter patch">
          <option value="">Semua patch</option>
          <option value="none">Tanpa patch</option>
          {patchVersions.map((version) => (
            <option key={version} value={version}>
              Patch {version}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          value={serviceType}
          onChange={(e) => setServiceType(e.target.value)}
          className="w-auto"
          aria-label="Filter tipe"
        >
          <option value="">Semua tipe</option>
          {Object.entries(SERVICE_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          value={status}
          onChange={(e) => setStatus(e.target.value as StatusFilter)}
          className="w-auto"
          aria-label="Filter status"
        >
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
          {showArchived ? <option value="archived">Diarsip</option> : null}
          <option value="all">Semua status</option>
        </NativeSelect>
      </div>
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                Tidak ada produk.
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className={row.original.isActive ? undefined : "text-muted-foreground"}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <p className="px-4 pb-4 text-[13px] text-muted-foreground">{table.getRowModel().rows.length} produk</p>
    </div>
  );
}

function SortHeader({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 hover:text-foreground">
      {label}
      <ArrowUpDownIcon className="size-3.5" />
    </button>
  );
}

function RowActions({ product }: { product: ProductRow }) {
  const deletable = product.orderCount === 0 && product.usedInPackageCount === 0;
  const editLink = (
    <Button variant="ghost" size="icon-sm" asChild>
      <Link href={`/admin/master/products/${product.productId}`} aria-label={`Ubah ${product.productName}`}>
        <PencilIcon />
      </Link>
    </Button>
  );

  if (product.archivedAt) {
    return (
      <div className="flex justify-end gap-1">
        {editLink}
        <ConfirmDialog
          title="Pulihkan produk?"
          description={`${product.productName} tampil lagi di Master data dengan status nonaktif.`}
          confirmLabel="Pulihkan"
          onConfirm={() => restoreProductAction(product.productId)}
          trigger={
            <Button variant="ghost" size="sm">
              Pulihkan
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex justify-end gap-1">
      {editLink}
      <ConfirmDialog
        title={product.isActive ? "Nonaktifkan produk?" : "Aktifkan produk?"}
        description={
          product.isActive
            ? `${product.productName} tidak tampil di pricelist dan tidak bisa dipilih saat input order.`
            : `${product.productName} tampil lagi di pricelist.`
        }
        confirmLabel={product.isActive ? "Nonaktifkan" : "Aktifkan"}
        onConfirm={() => setProductActiveAction(product.productId, product.isActive !== 1)}
        trigger={
          <Button variant="ghost" size="sm">
            {product.isActive ? "Nonaktifkan" : "Aktifkan"}
          </Button>
        }
      />
      {deletable ? (
        <ConfirmDialog
          destructive
          title="Hapus produk?"
          description={`${product.productName} belum pernah dipesan dan akan dihapus permanen.`}
          confirmLabel="Hapus"
          onConfirm={() => deleteProductAction(product.productId)}
          trigger={
            <Button variant="ghost" size="sm" className="text-destructive">
              Hapus
            </Button>
          }
        />
      ) : product.isActive === 0 && product.orderCount > 0 ? (
        <ConfirmDialog
          title="Arsipkan produk?"
          description={`${product.productName} sudah pernah dipesan, jadi tidak bisa dihapus. Produk disembunyikan dari Master data; riwayat order dan laporan tetap utuh.`}
          confirmLabel="Arsipkan"
          onConfirm={() => archiveProductAction(product.productId)}
          trigger={
            <Button variant="ghost" size="sm">
              Arsipkan
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
