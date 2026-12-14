import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { mysqlPool?: mysql.Pool };

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diisi.");
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: 10,
    timezone: "+07:00",
    decimalNumbers: false, // DECIMAL tetap string supaya tidak ada pembulatan float
  });
  // Zona waktu sesi DB = Asia/Jakarta, agar NOW()/CURRENT_TIMESTAMP konsisten.
  pool.on("connection", (connection) => {
    connection.query("SET time_zone = '+07:00'");
  });
  return pool;
}

// Simpan pool di globalThis agar tidak dibuat ulang setiap hot reload saat dev.
const pool = globalForDb.mysqlPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.mysqlPool = pool;

export const db = drizzle({ client: pool, schema, mode: "default" });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
