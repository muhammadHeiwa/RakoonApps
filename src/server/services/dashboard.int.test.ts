/**
 * Tes integrasi dashboard owner terhadap data contoh di db_toko_joki_test.
 * Tanggal "hari ini" diinjeksi; file tes lain membuat order pada tanggal sebenarnya,
 * jadi tes ini memakai Desember 2026 (data contoh) dan asersi minimum.
 */
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { getDashboard } from "./dashboard";

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

describe("getDashboard", () => {
  it("menghitung pendapatan per tanggal bayar dan produk terlaris tanpa isi paket", async () => {
    const data = await getDashboard("2026-12-10");

    expect(data.daily).toHaveLength(30);
    expect(data.monthly).toHaveLength(12);
    expect(data.monthly.at(-1)).toMatchObject({ key: "2026-12", current: true });

    // data contoh: bayar 160.000 (5 Des) dan 350.000 (10 Des)
    expect(data.daily.find((d) => d.key === "2026-12-05")).toMatchObject({ revenue: 160000, orders: 1 });
    expect(data.daily.at(-1)).toMatchObject({ key: "2026-12-10", current: true });
    expect(data.daily.at(-1)!.revenue).toBeGreaterThanOrEqual(350000);

    // isi paket (anak, harga 0) tidak dihitung: "Daily + Weekly Quest" hanya muncul sebagai isi paket
    const names = data.bestSellers.map((p) => p.productName);
    expect(names).not.toContain("Daily + Weekly Quest");
    const moc = data.bestSellers.find((p) => p.productName === "MOC 4.8 Starward");
    expect(moc?.timesOrdered).toBeGreaterThanOrEqual(2);
    expect(moc?.revenue).toBe("70000.00");

    expect(data.stats.pendingPayment).toBeGreaterThanOrEqual(1);
    expect(data.recentOrders.length).toBeGreaterThan(0);
  });
});
