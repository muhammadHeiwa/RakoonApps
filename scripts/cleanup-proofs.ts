// Cron retensi bukti pembayaran: hapus file bukti yang lebih dari 40 hari, lalu kosongkan
// proof_path dan isi proof_deleted_at. Record tetap disimpan. Berlaku untuk tb_payment dan
// bukti pelanggan yang ditolak (tb_payment_submission); yang masih menunggu tidak disentuh.
//
// Pakai lokal : pnpm proofs:cleanup --dry-run   (hanya menghitung)
//               pnpm proofs:cleanup
// Di VPS      : dijalankan cron, lihat deploy/crontab.example.
//
// Dijalankan langsung oleh Node (type stripping), jadi jangan impor modul dari src/.
// Log hanya berisi id dan jumlah, bukan path atau isi bukti.
import { stat, unlink } from "node:fs/promises";
import path from "node:path";
import mysql, { type Connection, type RowDataPacket } from "mysql2/promise";

export const PROOF_RETENTION_DAYS = 40;

export type CleanupResult = {
  /** Bukti yang melewati masa simpan. */
  due: number;
  /** File dihapus dan record diperbarui. */
  deleted: number;
  /** File sudah tidak ada di disk; record tetap diperbarui. */
  missing: number;
  /** payment_id (atau "ajuan-{submission_id}") yang gagal; record tidak diubah sehingga dicoba lagi besok. */
  failed: (number | string)[];
};

type ProofRow = RowDataPacket & { source: "payment" | "submission"; id: number; proof_path: string };

export async function cleanupProofs(
  conn: Connection,
  storageDir: string,
  { dryRun = false }: { dryRun?: boolean } = {},
): Promise<CleanupResult> {
  const root = path.resolve(storageDir);
  // Folder salah/tidak ter-mount: berhenti, jangan sampai semua bukti dianggap sudah terhapus.
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) throw new Error("Folder PROOF_STORAGE_DIR tidak ditemukan. Tidak ada yang diubah.");

  await conn.query("SET time_zone = '+07:00'"); // NOW() = Asia/Jakarta, sama dengan aplikasi
  const [rows] = await conn.execute<ProofRow[]>(
    `SELECT 'payment' AS source, tb_payment.payment_id AS id, tb_payment.proof_path
     FROM tb_payment
     WHERE tb_payment.proof_deleted_at IS NULL
       AND tb_payment.proof_path IS NOT NULL
       AND tb_payment.payment_date < NOW() - INTERVAL ${PROOF_RETENTION_DAYS} DAY
     UNION ALL
     SELECT 'submission', tb_payment_submission.submission_id, tb_payment_submission.proof_path
     FROM tb_payment_submission
     WHERE tb_payment_submission.submission_status = 'rejected'
       AND tb_payment_submission.proof_path IS NOT NULL
       AND tb_payment_submission.submitted_at < NOW() - INTERVAL ${PROOF_RETENTION_DAYS} DAY
     ORDER BY source, id`,
  );

  const result: CleanupResult = { due: rows.length, deleted: 0, missing: 0, failed: [] };
  if (dryRun) return result;

  for (const row of rows) {
    try {
      const file = path.resolve(root, row.proof_path);
      if (!file.startsWith(root + path.sep)) throw new Error("Path di luar folder bukti.");

      // File dulu, baru database: bila gagal di tengah, record masih menunjuk file dan dicoba lagi.
      const existed = await unlink(file).then(
        () => true,
        (err: NodeJS.ErrnoException) => {
          if (err.code === "ENOENT") return false;
          throw err;
        },
      );
      await conn.execute(
        row.source === "payment"
          ? `UPDATE tb_payment
             SET tb_payment.proof_path = NULL, tb_payment.proof_deleted_at = NOW()
             WHERE tb_payment.payment_id = ? AND tb_payment.proof_deleted_at IS NULL`
          : `UPDATE tb_payment_submission
             SET tb_payment_submission.proof_path = NULL, tb_payment_submission.proof_deleted_at = NOW()
             WHERE tb_payment_submission.submission_id = ?`,
        [row.id],
      );
      if (existed) result.deleted++;
      else result.missing++;
    } catch {
      result.failed.push(row.source === "payment" ? row.id : `ajuan-${row.id}`);
    }
  }
  return result;
}

async function main() {
  const { DATABASE_URL, PROOF_STORAGE_DIR } = process.env;
  if (!DATABASE_URL || !PROOF_STORAGE_DIR) throw new Error("DATABASE_URL dan PROOF_STORAGE_DIR wajib diisi.");
  const dryRun = process.argv.includes("--dry-run");

  const conn = await mysql.createConnection({ uri: DATABASE_URL });
  try {
    const result = await cleanupProofs(conn, PROOF_STORAGE_DIR, { dryRun });
    const summary = dryRun
      ? `dry-run: ${result.due} bukti melewati ${PROOF_RETENTION_DAYS} hari`
      : `${result.deleted} dihapus, ${result.missing} sudah tidak ada, ${result.failed.length} gagal`;
    console.log(`[${new Date().toISOString()}] retensi bukti: ${summary}`);
    if (result.failed.length > 0) {
      console.error(`bukti gagal (dicoba lagi besok): ${result.failed.join(", ")}`);
      process.exitCode = 1;
    }
  } finally {
    await conn.end();
  }
}

if (import.meta.main) {
  main().catch((err: unknown) => {
    const { code, message } = err as { code?: string; message?: string };
    console.error(`[${new Date().toISOString()}] retensi bukti GAGAL: ${code ?? message}`);
    process.exitCode = 1;
  });
}
