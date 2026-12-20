import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { ReportData } from "@/server/services/report";
import { buildReportWorkbook, excelDate, REPORT_SHEETS } from "./workbook";

const data: ReportData = {
  filter: { from: "2026-12-01", to: "2026-12-02", statuses: ["paid", "completed"] },
  summary: {
    totalOrders: 1,
    paidOrders: 1,
    salesCents: 12100000,
    tipCents: 500000,
    paymentCount: 2,
    averageCents: 6050000,
    tippedCount: 1,
    averageTipCents: 500000,
    activeCustomers: 1,
  },
  transactions: [
    {
      orderId: 1,
      orderCode: "KRD20261201001ABCDE",
      orderDate: "2026-12-01 10:22:39",
      customerId: 1,
      customerName: "Budi",
      customerUid: "0800123456",
      tiktokUsername: "budi.hsr",
      adminName: "Admin Utama",
      accountCount: 2,
      totalPrice: "121000.00",
      paidAmount: "121000.00",
      tipAmount: "5000.00",
      paymentMethod: "qris",
      paymentDate: "2026-12-02 08:00:00",
      orderStatus: "paid",
    },
  ],
  details: [
    {
      orderCode: "KRD20261201001ABCDE",
      orderDate: "2026-12-01 10:22:39",
      accountLabel: "Akun 1",
      productId: 1,
      productName: "Planet A - Area 1",
      category: "Exploring > Planet A",
      qty: 2,
      unitPrice: "10000.00",
      subtotal: "20000.00",
    },
  ],
  dailyRevenue: [
    { key: "2026-12-01", payments: 0, salesCents: 0, tipCents: 0 },
    { key: "2026-12-02", payments: 1, salesCents: 12100000, tipCents: 500000 },
  ],
  monthlyRevenue: [{ key: "2026-12", payments: 1, salesCents: 12100000, tipCents: 500000 }],
  tips: [{ paymentDate: "2026-12-02 08:00:00", orderCode: "KRD20261201001ABCDE", customerName: "Budi", tipAmount: "5000.00" }],
  bestSellers: [{ productId: 1, productName: "Planet A - Area 1", timesOrdered: 1, totalQty: 2, revenueCents: 2000000 }],
  customers: [
    {
      customerId: 1,
      customerName: "Budi",
      customerUid: "0800123456",
      tiktokUsername: "budi.hsr",
      orderCount: 1,
      spentCents: 12100000,
      lastOrderDate: "2026-12-01 10:22:39",
    },
  ],
  progress: [
    { orderCode: "KRD20261201001ABCDE", accountLabel: "Akun utama", productName: "Daily", tracking: "daily", target: 7, done: 4, missed: 1, unlogged: 2 },
    { orderCode: "KRD20261201001ABCDE", accountLabel: "Akun utama", productName: "Divergent Universe Mingguan", tracking: "weekly", target: 4, done: 1, missed: 0, unlogged: 3 },
  ],
};

async function load() {
  const buffer = await buildReportWorkbook(data);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return { buffer, workbook };
}

const headersOf = (sheet: ExcelJS.Worksheet) => (sheet.getRow(1).values as unknown[]).slice(1).map(String);
const columnOf = (sheet: ExcelJS.Worksheet, header: string) => headersOf(sheet).indexOf(header) + 1;

describe("excelDate", () => {
  it("jam dinding Jakarta dibaca Excel apa adanya", () => {
    expect(excelDate("2026-12-13 10:22:39").toISOString()).toBe("2026-12-13T10:22:39.000Z");
    expect(excelDate("2026-12-13").toISOString()).toBe("2026-12-13T00:00:00.000Z");
    expect(excelDate("2026-12").toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("buildReportWorkbook", () => {
  it("membuat file .xlsx dengan sheet yang benar", async () => {
    const { buffer, workbook } = await load();
    expect(buffer.subarray(0, 2).toString()).toBe("PK"); // zip/OOXML
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([...REPORT_SHEETS]);
  });

  it("setiap sheet: header tebal, baris pertama dibekukan, autofilter", async () => {
    const { workbook } = await load();
    for (const sheet of workbook.worksheets) {
      expect(sheet.getRow(1).font?.bold, sheet.name).toBe(true);
      expect(sheet.views[0], sheet.name).toMatchObject({ state: "frozen", ySplit: 1 });
      expect(sheet.autoFilter, sheet.name).toBeTruthy();
    }
  });

  it("kolom uang bertipe angka dengan format Rp", async () => {
    const { workbook } = await load();
    const transactions = workbook.getWorksheet("Transaksi")!;
    const total = transactions.getRow(2).getCell(columnOf(transactions, "Total"));
    expect(total.type).toBe(ExcelJS.ValueType.Number);
    expect(total.value).toBe(121000);
    expect(total.numFmt).toBe('"Rp"#,##0');

    const daily = workbook.getWorksheet("Pendapatan harian")!;
    expect(daily.getRow(3).getCell(3).value).toBe(121000);
    expect(daily.getRow(2).getCell(3).value).toBe(0);
  });

  it("tip: kolom, ringkasan, dan sheet Tip", async () => {
    const { workbook } = await load();
    const cell = (sheetName: string, row: number, header: string) => {
      const sheet = workbook.getWorksheet(sheetName)!;
      return sheet.getRow(row).getCell(columnOf(sheet, header));
    };
    expect(cell("Transaksi", 2, "Tip").value).toBe(5000);
    expect(cell("Transaksi", 2, "Total dibayar").value).toBe(126000);
    for (const [sheet, row] of [["Pendapatan harian", 3], ["Pendapatan bulanan", 2]] as const) {
      expect(["Penjualan", "Tip", "Total diterima"].map((header) => cell(sheet, row, header).value)).toEqual([121000, 5000, 126000]);
    }
    expect(headersOf(workbook.getWorksheet("Tip")!)).toEqual(["Tanggal bayar", "Kode pesanan", "Pelanggan", "Tip"]);
    expect(cell("Tip", 2, "Tip").numFmt).toBe('"Rp"#,##0');
    expect(cell("Tip", 2, "Tanggal bayar").type).toBe(ExcelJS.ValueType.Date);

    const summary = new Map<string, ExcelJS.Cell>();
    workbook.getWorksheet("Ringkasan")!.eachRow((row) => summary.set(String(row.getCell(1).value), row.getCell(2)));
    const value = (metric: string) => summary.get(metric)!.value;
    expect([value("Penjualan"), value("Tip"), value("Total diterima")]).toEqual([121000, 5000, 126000]);
    expect([value("Order dengan tip"), value("Rata-rata tip"), value("Persentase order bertip")]).toEqual([1, 5000, 0.5]);
    expect(summary.get("Persentase order bertip")!.numFmt).toBe("0.00%");
  });

  it("sheet Progres: jenis harian/mingguan dan angka bertipe angka", async () => {
    const { workbook } = await load();
    const progress = workbook.getWorksheet("Progres")!;
    expect(headersOf(progress)).toEqual([
      "Kode pesanan", "Akun", "Produk", "Jenis", "Target", "Selesai", "Terlewat", "Belum dicatat",
    ]);
    expect(progress.getRow(2).getCell(4).value).toBe("Harian");
    expect(progress.getRow(3).getCell(4).value).toBe("Mingguan");
    expect(progress.getRow(3).getCell(8).type).toBe(ExcelJS.ValueType.Number);
    expect(progress.getRow(3).getCell(8).value).toBe(3);
  });

  it("tanggal sebagai tanggal Excel asli", async () => {
    const { workbook } = await load();
    const transactions = workbook.getWorksheet("Transaksi")!;
    const orderDate = transactions.getRow(2).getCell(columnOf(transactions, "Tanggal pesan"));
    expect(orderDate.type).toBe(ExcelJS.ValueType.Date);
    expect((orderDate.value as Date).toISOString()).toBe("2026-12-01T10:22:39.000Z");
    expect(orderDate.numFmt).toBe("yyyy-mm-dd hh:mm:ss");
  });

  it("UID game tetap teks (angka 0 di depan tidak hilang)", async () => {
    const { workbook } = await load();
    const transactions = workbook.getWorksheet("Transaksi")!;
    expect(transactions.getRow(2).getCell(columnOf(transactions, "UID game")).value).toBe("0800123456");
  });

  it("tidak ada kolom catatan, bukti, tiket Discord, atau password", async () => {
    const { workbook } = await load();
    const forbidden = /notes|catatan|proof|bukti|discord|ticket|tiket|password/i;
    for (const sheet of workbook.worksheets) {
      for (const header of headersOf(sheet)) expect(header, `${sheet.name}: ${header}`).not.toMatch(forbidden);
    }
  });
});
