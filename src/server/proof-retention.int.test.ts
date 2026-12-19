/** Tes integrasi cron retensi bukti (scripts/cleanup-proofs.ts) terhadap db_toko_joki_test. */
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import mysql, { type Connection, type RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cleanupProofs } from "../../scripts/cleanup-proofs";

// Payment 1 dan 2 berasal dari data contoh.
let conn: Connection;
let base: string;
let root: string;
let original: RowDataPacket[];

const setPayment = (id: number, proofPath: string, age: string) =>
  conn.query(
    `UPDATE tb_payment SET tb_payment.proof_path = ?, tb_payment.proof_deleted_at = NULL,
       tb_payment.payment_date = NOW() - INTERVAL ${age} WHERE tb_payment.payment_id = ?`,
    [proofPath, id],
  );
const payment = async (id: number) =>
  (await conn.query<RowDataPacket[]>("SELECT * FROM tb_payment WHERE tb_payment.payment_id = ?", [id]))[0][0]!;

beforeAll(async () => {
  conn = await mysql.createConnection({ uri: process.env.DATABASE_URL, dateStrings: true });
  await conn.query("SET time_zone = '+07:00'");
  [original] = await conn.query<RowDataPacket[]>("SELECT * FROM tb_payment");
  // Payment lain (dari tes lain) tidak boleh ikut terhitung.
  await conn.query("UPDATE tb_payment SET tb_payment.payment_date = NOW()");
});

beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), "rakoon-retensi-"));
  root = path.join(base, "proofs");
  await mkdir(path.join(root, "2026/12"), { recursive: true });
  await writeFile(path.join(root, "2026/12/lama.webp"), "x");
  await writeFile(path.join(root, "2026/12/baru.webp"), "x");
  await setPayment(1, "2026/12/lama.webp", "41 DAY");
  await setPayment(2, "2026/12/baru.webp", "39 DAY");
  return () => rm(base, { recursive: true, force: true });
});

afterAll(async () => {
  for (const row of original) {
    await conn.query(
      `UPDATE tb_payment SET tb_payment.proof_path = ?, tb_payment.proof_deleted_at = ?, tb_payment.payment_date = ?
       WHERE tb_payment.payment_id = ?`,
      [row.proof_path, row.proof_deleted_at, row.payment_date, row.payment_id],
    );
  }
  await conn.end();
});

describe("retensi bukti pembayaran", () => {
  it("menghapus bukti lebih dari 40 hari; record tetap ada dan bukti baru tidak tersentuh", async () => {
    const amount = (await payment(1)).amount;
    expect(await cleanupProofs(conn, root)).toEqual({ due: 1, deleted: 1, missing: 0, failed: [] });

    expect(existsSync(path.join(root, "2026/12/lama.webp"))).toBe(false);
    expect(await payment(1)).toMatchObject({ proof_path: null, amount });
    expect((await payment(1)).proof_deleted_at).not.toBeNull();

    expect(existsSync(path.join(root, "2026/12/baru.webp"))).toBe(true);
    expect(await payment(2)).toMatchObject({ proof_path: "2026/12/baru.webp", proof_deleted_at: null });

    // Dijalankan lagi: tidak ada pekerjaan.
    expect((await cleanupProofs(conn, root)).due).toBe(0);
  });

  it("bukti pelanggan: yang ditolak dihapus, yang masih menunggu tidak", async () => {
    await writeFile(path.join(root, "2026/12/tolak.webp"), "x");
    await writeFile(path.join(root, "2026/12/tunggu.webp"), "x");
    await conn.query(
      `INSERT INTO tb_payment_submission (order_id, amount, proof_path, submission_status, submitted_at) VALUES
       (2, 1000, '2026/12/tolak.webp', 'rejected', NOW() - INTERVAL 41 DAY),
       (2, 1000, '2026/12/tunggu.webp', 'pending', NOW() - INTERVAL 41 DAY)`,
    );
    try {
      expect(await cleanupProofs(conn, root)).toEqual({ due: 2, deleted: 2, missing: 0, failed: [] });
      expect(existsSync(path.join(root, "2026/12/tolak.webp"))).toBe(false);
      expect(existsSync(path.join(root, "2026/12/tunggu.webp"))).toBe(true);
    } finally {
      await conn.query("DELETE FROM tb_payment_submission WHERE tb_payment_submission.order_id = 2");
    }
  });

  it("dry-run hanya menghitung", async () => {
    expect((await cleanupProofs(conn, root, { dryRun: true })).due).toBe(1);
    expect(existsSync(path.join(root, "2026/12/lama.webp"))).toBe(true);
    expect((await payment(1)).proof_path).toBe("2026/12/lama.webp");
  });

  it("file yang sudah tidak ada tetap ditandai terhapus", async () => {
    await rm(path.join(root, "2026/12/lama.webp"));
    expect(await cleanupProofs(conn, root)).toMatchObject({ deleted: 0, missing: 1 });
    expect((await payment(1)).proof_deleted_at).not.toBeNull();
  });

  it("gagal menghapus atau path di luar folder: record tidak diubah", async () => {
    await writeFile(path.join(base, "luar.webp"), "x");
    await setPayment(1, "../luar.webp", "41 DAY");
    await mkdir(path.join(root, "folder"));
    await setPayment(2, "folder", "41 DAY"); // unlink folder selalu gagal

    expect(await cleanupProofs(conn, root)).toEqual({ due: 2, deleted: 0, missing: 0, failed: [1, 2] });
    expect(existsSync(path.join(base, "luar.webp"))).toBe(true);
    expect((await payment(1)).proof_deleted_at).toBeNull();
    expect((await payment(2)).proof_path).toBe("folder");
  });

  it("folder bukti tidak ditemukan: berhenti tanpa mengubah apa pun", async () => {
    await expect(cleanupProofs(conn, path.join(base, "salah"))).rejects.toThrow("tidak ditemukan");
    expect((await payment(1)).proof_path).toBe("2026/12/lama.webp");
  });
});
