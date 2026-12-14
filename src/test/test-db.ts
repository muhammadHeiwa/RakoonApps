import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";

export const TEST_DB_NAME = "db_toko_joki_test";

/** URL database tes: sama dengan DATABASE_URL tetapi nama database diganti. */
export function testDatabaseUrl(): string {
  const base = process.env.DATABASE_URL ?? "mysql://root@localhost:3306/db_toko_joki";
  const url = new URL(base);
  url.pathname = `/${TEST_DB_NAME}`;
  return url.toString();
}

/**
 * Buat ulang database tes dari database/db_toko_joki.sql.
 * Direktif DELIMITER hanya dikenal klien mysql CLI, jadi dihapus; server mampu
 * mem-parse CREATE TRIGGER ... BEGIN ... END sebagai satu statement.
 */
export async function recreateTestDatabase() {
  const sqlText = readFileSync("database/db_toko_joki.sql", "utf8")
    .replaceAll("db_toko_joki", TEST_DB_NAME)
    .replace(/^DELIMITER .*$/gm, "")
    .replace(/^END\/\/$/gm, "END;");

  const url = new URL(testDatabaseUrl());
  url.pathname = "/";
  const conn = await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
  try {
    await conn.query(sqlText);
  } finally {
    await conn.end();
  }
}
