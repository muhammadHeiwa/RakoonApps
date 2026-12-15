/** Tes integrasi cek pesanan publik terhadap data contoh di db_toko_joki_test. */
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { checkOrder } from "./order-check";

afterAll(async () => {
  const client = (db as unknown as { $client: { end: () => Promise<void> } }).$client;
  await client.end();
});

describe("checkOrder", () => {
  it("kode + WA cocok -> data order per akun, tanpa nomor WA", async () => {
    const result = await checkOrder({ orderCode: " krd20261205001anb9p ", whatsappNumber: "+62 812-3456-7890" });
    expect(result).toMatchObject({
      orderCode: "KRD20261205001ANB9P",
      orderDate: "2026-12-05 10:00:00",
      estimatedCompletion: "2027-01-03 22:00:00",
      total: "160000.00",
    });
    expect(result!.accounts.map((a) => a.accountLabel)).toEqual(["Akun 1", "Akun 2"]);
    expect(result!.accounts[1]!.items).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain("081234567890");
  });

  it("salah satu tidak cocok -> null (tanpa membedakan penyebab)", async () => {
    // WA milik pelanggan lain
    expect(await checkOrder({ orderCode: "KRD20261205001ANB9P", whatsappNumber: "081298765432" })).toBeNull();
    // kode tidak ada
    expect(await checkOrder({ orderCode: "KRD20261205009AAAAA", whatsappNumber: "081234567890" })).toBeNull();
  });

  it("format salah ditolak validasi", async () => {
    await expect(checkOrder({ orderCode: "KRD123", whatsappNumber: "081234567890" })).rejects.toThrow("Format kode order");
    await expect(checkOrder({ orderCode: "KRD20261205001ANB9P", whatsappNumber: "12" })).rejects.toThrow("WhatsApp");
  });
});
