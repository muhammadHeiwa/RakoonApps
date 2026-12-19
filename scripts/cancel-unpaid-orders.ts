// Cron self order: batalkan order buatan pelanggan (admin_id NULL) yang belum dibayar 24 jam.
// Tidak dibatalkan bila ada bukti yang menunggu konfirmasi, atau bukti terakhirnya baru
// diperiksa kurang dari 24 jam lalu (pelanggan diberi waktu mengirim ulang).
// Order yang diinput admin tidak pernah disentuh.
//
// Pakai lokal : pnpm orders:cancel-unpaid
// Di VPS      : dijalankan cron tiap jam, lihat deploy/crontab.example.
//
// Dijalankan langsung oleh Node (type stripping), jadi jangan impor modul dari src/.
import mysql, { type Connection, type ResultSetHeader } from "mysql2/promise";

/** Samakan dengan SELF_ORDER_PAY_HOURS di src/lib/self-order.ts. */
export const UNPAID_HOURS = 24;

export async function cancelUnpaidOrders(conn: Connection): Promise<number> {
  await conn.query("SET time_zone = '+07:00'"); // NOW() = Asia/Jakarta, sama dengan aplikasi
  const [result] = await conn.execute<ResultSetHeader>(
    `UPDATE tb_order
     SET tb_order.order_status = 'cancelled'
     WHERE tb_order.admin_id IS NULL
       AND tb_order.order_status = 'pending_payment'
       AND tb_order.order_date < NOW() - INTERVAL ${UNPAID_HOURS} HOUR
       AND NOT EXISTS (
         SELECT 1 FROM tb_payment_submission
         WHERE tb_payment_submission.order_id = tb_order.order_id
           AND (tb_payment_submission.submission_status = 'pending'
                OR tb_payment_submission.reviewed_at >= NOW() - INTERVAL ${UNPAID_HOURS} HOUR)
       )`,
  );
  return result.affectedRows;
}

async function main() {
  const { DATABASE_URL } = process.env;
  if (!DATABASE_URL) throw new Error("DATABASE_URL wajib diisi.");
  const conn = await mysql.createConnection({ uri: DATABASE_URL });
  try {
    const cancelled = await cancelUnpaidOrders(conn);
    // Dijalankan tiap jam: hanya catat bila ada yang dibatalkan.
    if (cancelled > 0) console.log(`[${new Date().toISOString()}] self order belum dibayar: ${cancelled} dibatalkan`);
  } finally {
    await conn.end();
  }
}

if (import.meta.main) {
  main().catch((err: unknown) => {
    const { code, message } = err as { code?: string; message?: string };
    console.error(`[${new Date().toISOString()}] pembatalan self order GAGAL: ${code ?? message}`);
    process.exitCode = 1;
  });
}
