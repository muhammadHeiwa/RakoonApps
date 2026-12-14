import { defineConfig } from "drizzle-kit";

// Sumber kebenaran skema adalah database/db_toko_joki.sql.
// Hanya `drizzle-kit pull` yang dipakai; jangan `push` / `generate` / `migrate`.
export default defineConfig({
  dialect: "mysql",
  schema: "./src/server/db/schema.ts",
  out: "./.drizzle-pull", // hasil mentah pull, tidak di-commit; rapikan manual ke schema.ts
  dbCredentials: { url: process.env.DATABASE_URL ?? "mysql://root@localhost:3306/db_toko_joki" },
  tablesFilter: ["tb_*", "view_*"],
});
