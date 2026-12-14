import { existsSync } from "node:fs";
import { recreateTestDatabase } from "./test-db";

/** Dijalankan sekali sebelum semua tes: siapkan database tes yang bersih. */
export default async function globalSetup() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  await recreateTestDatabase();
}
