/**
 * Kalkulator simulasi harga pricelist publik. Berjalan hanya di browser (tidak ada data yang dikirim ke server).
 *
 * Keputusan pemilik:
 * - Produk harga manual boleh ditambahkan, tetapi tidak dihitung ke total.
 * - Hasil bisa disalin sebagai ringkasan teks.
 * - Simulasi tidak disimpan (hilang saat refresh).
 * Aturan qty mengikuti input order admin: minimal `minQty`, paket selalu 1.
 */
import type { ServiceType, Unit } from "./constants";
import { formatRupiah } from "./format";

export const MAX_SIM_QTY = 999;

export type SimProduct = {
  productId: number;
  productName: string;
  serviceType: ServiceType;
  unit: Unit;
  /** DECIMAL dari DB ("3000.00"); null bila harga manual. */
  price: string | null;
  isManualPrice: boolean;
  minQty: number;
};

export type SimLine = { productId: number; qty: number };

/** "3000.00" -> 300000 (sen). Menghindari galat floating point saat menjumlah. */
export function toCents(value: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error(`Harga tidak valid: ${value}`);
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export const centsToRupiah = (cents: number) => formatRupiah((cents / 100).toFixed(2));

export const unitLabel = (unit: Unit) => (unit === "day" ? "hari" : "item");

/** Batas qty yang valid untuk sebuah produk. */
export function qtyRange(product: SimProduct): { min: number; max: number } {
  if (product.serviceType === "package") return { min: 1, max: 1 };
  return { min: Math.max(1, product.minQty), max: MAX_SIM_QTY };
}

export function clampQty(product: SimProduct, qty: number): number {
  const { min, max } = qtyRange(product);
  if (!Number.isFinite(qty)) return min;
  return Math.min(max, Math.max(min, Math.trunc(qty)));
}

/**
 * Tambah produk ke simulasi. Produk satuan item yang sudah ada ditambah 1;
 * produk per hari dan paket tidak digandakan.
 */
export function addLine(lines: SimLine[], product: SimProduct): SimLine[] {
  const existing = lines.find((line) => line.productId === product.productId);
  if (!existing) return [...lines, { productId: product.productId, qty: clampQty(product, product.minQty) }];
  if (product.unit === "day" || product.serviceType === "package") return lines;
  return lines.map((line) =>
    line.productId === product.productId ? { ...line, qty: clampQty(product, line.qty + 1) } : line,
  );
}

/** Tambah produk dengan qty tertentu, atau ganti qty bila sudah ada (dipakai modal detail produk). */
export function upsertLine(lines: SimLine[], product: SimProduct, qty: number): SimLine[] {
  const next = clampQty(product, qty);
  return lines.some((line) => line.productId === product.productId)
    ? lines.map((line) => (line.productId === product.productId ? { ...line, qty: next } : line))
    : [...lines, { productId: product.productId, qty: next }];
}

export function setLineQty(lines: SimLine[], product: SimProduct, qty: number): SimLine[] {
  return lines.map((line) => (line.productId === product.productId ? { ...line, qty: clampQty(product, qty) } : line));
}

export function removeLine(lines: SimLine[], productId: number): SimLine[] {
  return lines.filter((line) => line.productId !== productId);
}

/** Subtotal dalam sen; null untuk produk harga manual. */
export function lineSubtotalCents(product: SimProduct, qty: number): number | null {
  if (product.isManualPrice || product.price === null) return null;
  return toCents(product.price) * qty;
}

export type SimResult = {
  rows: { product: SimProduct; qty: number; subtotalCents: number | null }[];
  totalCents: number;
  manualCount: number;
};

/** Hitung simulasi. Baris yang produknya tidak ada lagi di pricelist diabaikan. */
export function simulate(lines: SimLine[], products: Map<number, SimProduct>): SimResult {
  const rows = lines.flatMap((line) => {
    const product = products.get(line.productId);
    return product ? [{ product, qty: line.qty, subtotalCents: lineSubtotalCents(product, line.qty) }] : [];
  });
  return {
    rows,
    totalCents: rows.reduce((sum, row) => sum + (row.subtotalCents ?? 0), 0),
    manualCount: rows.filter((row) => row.subtotalCents === null).length,
  };
}

/** Teks ringkasan untuk ditempel pelanggan ke tiket Discord/WA. */
export function buildSummaryText(gameName: string, result: SimResult): string {
  const lines = result.rows.map(({ product, qty, subtotalCents }) => {
    const amount = subtotalCents === null ? "harga menyesuaikan" : centsToRupiah(subtotalCents);
    return `- ${product.productName} x ${qty} ${unitLabel(product.unit)} = ${amount}`;
  });
  const manual = result.manualCount > 0 ? ` (+${result.manualCount} item harga menyesuaikan)` : "";
  return [
    `Simulasi harga RakoonApps - ${gameName}`,
    ...lines,
    `Perkiraan total: ${centsToRupiah(result.totalCents)}${manual}`,
    "Ini simulasi, bukan tagihan. Harga final dikonfirmasi admin.",
  ].join("\n");
}
