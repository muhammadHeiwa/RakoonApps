/** Tes integrasi cek pesanan publik terhadap data contoh di db_toko_joki_test. */
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { checkOrder } from "./order-check";

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

describe("checkOrder", () => {
  it("kode + UID utama cocok (pemisah diabaikan) -> data order per akun, tanpa UID", async () => {
    const result = await checkOrder({ orderCode: " krd20261205001anb9p ", gameUid: "800 123-456" });
    expect(result).toMatchObject({
      orderCode: "KRD20261205001ANB9P",
      orderDate: "2026-12-05 10:00:00",
      estimatedCompletion: "2027-01-03 22:00:00",
      total: "160000.00",
    });
    expect(result!.accounts.map((a) => a.accountLabel)).toEqual(["Akun 1", "Akun 2"]);
    expect(result!.accounts[1]!.items).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain("800123456");
  });

  it("salah satu tidak cocok -> null (tanpa membedakan penyebab)", async () => {
    // UID milik pelanggan lain
    expect(await checkOrder({ orderCode: "KRD20261205001ANB9P", gameUid: "801112223" })).toBeNull();
    expect(await checkOrder({ orderCode: "KRD20261210001QX7TM", gameUid: "800123456" })).toBeNull();
    // UID akun kedua di order yang sama bukan UID utama
    expect(await checkOrder({ orderCode: "KRD20261205001ANB9P", gameUid: "800654321" })).toBeNull();
    // kode tidak ada
    expect(await checkOrder({ orderCode: "KRD20261205009AAAAA", gameUid: "800123456" })).toBeNull();
  });

  it("progres harian tampil tanpa catatan dan nama admin", async () => {
    const result = (await checkOrder({ orderCode: "KRD20261205001ANB9P", gameUid: "800123456" }))!;
    const daily = result.progress.find((item) => item.productName === "Daily")!;
    expect(daily).toMatchObject({ accountLabel: "Akun 2", progressTracking: "daily", qty: 30, startDate: "2026-12-05" });
    expect(daily.logs.slice(0, 3)).toEqual([
      { logDate: "2026-12-05", progressStatus: "done" },
      { logDate: "2026-12-06", progressStatus: "done" },
      { logDate: "2026-12-07", progressStatus: "missed" },
    ]);
    expect(JSON.stringify(result)).not.toMatch(/Akun sedang dipakai|Admin Utama/);
  });

  it("order menunggu bayar: pembayaran ditawarkan, progres belum", async () => {
    const result = (await checkOrder({ orderCode: "KRD20261210001QX7TM", gameUid: "801112223" }))!;
    expect(result).toMatchObject({ payment: { status: "unpaid" }, autoCancel: false, progress: [] });
  });

  it("format salah ditolak validasi", async () => {
    await expect(checkOrder({ orderCode: "KRD123", gameUid: "800123456" })).rejects.toThrow("Format kode order");
    await expect(checkOrder({ orderCode: "KRD20261205001ANB9P", gameUid: "12" })).rejects.toThrow("5–20 digit");
    await expect(checkOrder({ orderCode: "KRD20261205001ANB9P", gameUid: "sinta@example.com" })).rejects.toThrow("hanya boleh berisi angka");
  });
});
