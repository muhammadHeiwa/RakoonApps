import "server-only";
import ExcelJS from "exceljs";
import { formatRupiah } from "@/lib/format";
import { PROGRESS_TRACKING_LABELS } from "@/lib/progress";
import { ORDER_STATUS_META, PAYMENT_METHOD_LABELS } from "@/lib/status";
import type { ReportData } from "@/server/services/report";

/**
 * Menyusun file .xlsx laporan dari ReportData.
 * - Setiap sheet: header tebal, baris pertama dibekukan, autofilter, lebar kolom mengikuti isi.
 * - Uang: angka dengan format "Rp"#,##0 (bukan teks). Tanggal: tanggal Excel asli berisi
 *   jam dinding Asia/Jakarta (Excel tidak menyimpan zona waktu).
 */

type CellKind = "text" | "integer" | "money" | "percent" | "datetime" | "date" | "month";
type RawValue = string | number | null;
type ColumnSpec<T> = {
  header: string;
  kind: CellKind | ((row: T) => CellKind);
  value: (row: T) => RawValue;
};

const NUM_FMT: Record<CellKind, string | undefined> = {
  text: undefined,
  integer: "0",
  money: '"Rp"#,##0',
  percent: "0.00%",
  datetime: "yyyy-mm-dd hh:mm:ss",
  date: "yyyy-mm-dd",
  month: "yyyy-mm",
};

const MIN_WIDTH = 8;
const MAX_WIDTH = 60;

/** "2026-12-13 10:22:39" / "2026-12-13" / "2026-12" (jam Jakarta) -> Date yang dibaca Excel apa adanya. */
export function excelDate(value: string): Date {
  const [datePart = "", timePart = "00:00:00"] = value.split(" ");
  const [y, m = 1, d = 1] = datePart.split("-").map(Number) as [number, number?, number?];
  const [h = 0, mi = 0, s = 0] = timePart.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, h, mi, s));
}

function cellValue(kind: CellKind, raw: RawValue): ExcelJS.CellValue {
  if (raw === null || raw === "") return null;
  switch (kind) {
    case "integer":
    case "money":
    case "percent":
      return typeof raw === "number" ? raw : Number(raw);
    case "datetime":
    case "date":
    case "month":
      return excelDate(String(raw));
    default:
      return String(raw);
  }
}

/** Perkiraan lebar tampilan (karakter) untuk menyesuaikan lebar kolom. */
function displayLength(kind: CellKind, raw: RawValue): number {
  if (raw === null || raw === "") return 0;
  switch (kind) {
    case "money":
      return formatRupiah(Number(raw)).length;
    case "datetime":
      return 19;
    case "date":
      return 10;
    case "month":
      return 7;
    default:
      return String(raw).length;
  }
}

function addTableSheet<T>(workbook: ExcelJS.Workbook, name: string, columns: ColumnSpec<T>[], rows: T[]) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  const widths = columns.map((column) => column.header.length);

  sheet.addRow(columns.map((column) => column.header));
  for (const row of rows) {
    const excelRow = sheet.addRow([]);
    columns.forEach((column, index) => {
      const kind = typeof column.kind === "function" ? column.kind(row) : column.kind;
      const raw = column.value(row);
      const cell = excelRow.getCell(index + 1);
      cell.value = cellValue(kind, raw);
      const numFmt = NUM_FMT[kind];
      if (numFmt) cell.numFmt = numFmt;
      widths[index] = Math.max(widths[index]!, displayLength(kind, raw));
    });
  }

  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column, index) => {
    column.width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, widths[index]! + 2));
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return sheet;
}

const money = (cents: number) => cents / 100;
const statusLabel = (status: keyof typeof ORDER_STATUS_META) => ORDER_STATUS_META[status].label;

export const REPORT_SHEETS = [
  "Ringkasan",
  "Transaksi",
  "Detail penjualan",
  "Pendapatan harian",
  "Pendapatan bulanan",
  "Tip",
  "Produk terlaris",
  "Pelanggan",
  "Progres",
] as const;

export async function buildReportWorkbook(data: ReportData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RakoonApps";
  workbook.created = new Date();

  // 1. Ringkasan
  const { summary, filter } = data;
  type SummaryRow = { metric: string; kind: CellKind; value: RawValue; note: string };
  const summaryRows: SummaryRow[] = [
    { metric: "Periode", kind: "text", value: `${filter.from} s/d ${filter.to}`, note: "Tanggal pesan, Asia/Jakarta" },
    { metric: "Status pesanan", kind: "text", value: filter.statuses.map(statusLabel).join(", "), note: "Filter status" },
    { metric: "Total pesanan", kind: "integer", value: summary.totalOrders, note: "Pesanan sesuai filter" },
    { metric: "Pesanan lunas", kind: "integer", value: summary.paidOrders, note: "Pesanan sesuai filter yang sudah dibayar" },
    {
      metric: "Penjualan",
      kind: "money",
      value: money(summary.salesCents),
      note: "Pembayaran tanpa tip, per tanggal bayar dalam periode; pesanan dibatalkan tidak dihitung",
    },
    { metric: "Tip", kind: "money", value: money(summary.tipCents), note: "Tip dari pembayaran yang sama" },
    { metric: "Total diterima", kind: "money", value: money(summary.salesCents + summary.tipCents), note: "Penjualan + Tip" },
    { metric: "Order dengan tip", kind: "integer", value: summary.tippedCount, note: `Dari ${summary.paymentCount} pembayaran dalam periode` },
    {
      metric: "Rata-rata tip",
      kind: "money",
      value: money(summary.averageTipCents),
      note: "Tip / jumlah order dengan tip",
    },
    {
      metric: "Persentase order bertip",
      kind: "percent",
      value: summary.paymentCount > 0 ? summary.tippedCount / summary.paymentCount : 0,
      note: "Order dengan tip / jumlah pembayaran dalam periode",
    },
    {
      metric: "Rata-rata nilai transaksi",
      kind: "money",
      value: money(summary.averageCents),
      note: `Penjualan / ${summary.paymentCount} pembayaran`,
    },
    { metric: "Pelanggan aktif", kind: "integer", value: summary.activeCustomers, note: "Pelanggan dengan pesanan sesuai filter" },
  ];
  addTableSheet<SummaryRow>(
    workbook,
    "Ringkasan",
    [
      { header: "Metrik", kind: "text", value: (row) => row.metric },
      { header: "Nilai", kind: (row) => row.kind, value: (row) => row.value },
      { header: "Keterangan", kind: "text", value: (row) => row.note },
    ],
    summaryRows,
  );

  // 2. Transaksi
  addTableSheet(
    workbook,
    "Transaksi",
    [
      { header: "Kode pesanan", kind: "text", value: (row) => row.orderCode },
      { header: "Tanggal pesan", kind: "datetime", value: (row) => row.orderDate },
      { header: "Pelanggan", kind: "text", value: (row) => row.customerName },
      { header: "UID game", kind: "text", value: (row) => row.customerUid },
      { header: "Username TikTok", kind: "text", value: (row) => row.tiktokUsername },
      { header: "Admin pencatat", kind: "text", value: (row) => row.adminName ?? "Self order" },
      { header: "Jumlah akun", kind: "integer", value: (row) => row.accountCount },
      { header: "Total", kind: "money", value: (row) => row.totalPrice },
      { header: "Tip", kind: "money", value: (row) => row.tipAmount },
      {
        header: "Total dibayar",
        kind: "money",
        value: (row) => (row.paidAmount === null ? null : Number(row.paidAmount) + Number(row.tipAmount)),
      },
      { header: "Metode bayar", kind: "text", value: (row) => (row.paymentMethod ? PAYMENT_METHOD_LABELS[row.paymentMethod] : null) },
      { header: "Tanggal bayar", kind: "datetime", value: (row) => row.paymentDate },
      { header: "Status", kind: "text", value: (row) => statusLabel(row.orderStatus) },
    ],
    data.transactions,
  );

  // 3. Detail penjualan (baris berbayar saja)
  addTableSheet(
    workbook,
    "Detail penjualan",
    [
      { header: "Kode pesanan", kind: "text", value: (row) => row.orderCode },
      { header: "Tanggal pesan", kind: "datetime", value: (row) => row.orderDate },
      { header: "Akun", kind: "text", value: (row) => row.accountLabel },
      { header: "Produk", kind: "text", value: (row) => row.productName },
      { header: "Kategori", kind: "text", value: (row) => row.category },
      { header: "Qty", kind: "integer", value: (row) => row.qty },
      { header: "Harga", kind: "money", value: (row) => row.unitPrice },
      { header: "Subtotal", kind: "money", value: (row) => row.subtotal },
    ],
    data.details,
  );

  // 4. Pendapatan harian dan bulanan (tanggal bayar)
  addTableSheet(
    workbook,
    "Pendapatan harian",
    [
      { header: "Tanggal bayar", kind: "date", value: (row) => row.key },
      { header: "Jumlah pembayaran", kind: "integer", value: (row) => row.payments },
      { header: "Penjualan", kind: "money", value: (row) => money(row.salesCents) },
      { header: "Tip", kind: "money", value: (row) => money(row.tipCents) },
      { header: "Total diterima", kind: "money", value: (row) => money(row.salesCents + row.tipCents) },
    ],
    data.dailyRevenue,
  );
  addTableSheet(
    workbook,
    "Pendapatan bulanan",
    [
      { header: "Bulan", kind: "month", value: (row) => row.key },
      { header: "Jumlah pembayaran", kind: "integer", value: (row) => row.payments },
      { header: "Penjualan", kind: "money", value: (row) => money(row.salesCents) },
      { header: "Tip", kind: "money", value: (row) => money(row.tipCents) },
      { header: "Total diterima", kind: "money", value: (row) => money(row.salesCents + row.tipCents) },
    ],
    data.monthlyRevenue,
  );

  // Tip per pembayaran (tanggal bayar)
  addTableSheet(
    workbook,
    "Tip",
    [
      { header: "Tanggal bayar", kind: "datetime", value: (row) => row.paymentDate },
      { header: "Kode pesanan", kind: "text", value: (row) => row.orderCode },
      { header: "Pelanggan", kind: "text", value: (row) => row.customerName },
      { header: "Tip", kind: "money", value: (row) => row.tipAmount },
    ],
    data.tips,
  );

  // 5. Produk terlaris
  addTableSheet(
    workbook,
    "Produk terlaris",
    [
      { header: "Produk", kind: "text", value: (row) => row.productName },
      { header: "Jumlah dipesan", kind: "integer", value: (row) => row.timesOrdered },
      { header: "Total qty", kind: "integer", value: (row) => row.totalQty },
      { header: "Pendapatan", kind: "money", value: (row) => money(row.revenueCents) },
    ],
    data.bestSellers,
  );

  // 6. Pelanggan
  addTableSheet(
    workbook,
    "Pelanggan",
    [
      { header: "Nama", kind: "text", value: (row) => row.customerName },
      { header: "UID game", kind: "text", value: (row) => row.customerUid },
      { header: "Username TikTok", kind: "text", value: (row) => row.tiktokUsername },
      { header: "Jumlah pesanan", kind: "integer", value: (row) => row.orderCount },
      { header: "Total belanja", kind: "money", value: (row) => money(row.spentCents) },
      { header: "Pesanan terakhir", kind: "datetime", value: (row) => row.lastOrderDate },
    ],
    data.customers,
  );

  // 7. Progres item harian/mingguan
  addTableSheet(
    workbook,
    "Progres",
    [
      { header: "Kode pesanan", kind: "text", value: (row) => row.orderCode },
      { header: "Akun", kind: "text", value: (row) => row.accountLabel },
      { header: "Produk", kind: "text", value: (row) => row.productName },
      { header: "Jenis", kind: "text", value: (row) => PROGRESS_TRACKING_LABELS[row.tracking] },
      { header: "Target", kind: "integer", value: (row) => row.target },
      { header: "Selesai", kind: "integer", value: (row) => row.done },
      { header: "Terlewat", kind: "integer", value: (row) => row.missed },
      { header: "Belum dicatat", kind: "integer", value: (row) => row.unlogged },
    ],
    data.progress,
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
