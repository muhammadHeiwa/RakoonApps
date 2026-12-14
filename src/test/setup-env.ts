import { existsSync } from "node:fs";
import { testDatabaseUrl } from "./test-db";

// Semua tes memakai database tes, tidak pernah database development.
if (existsSync(".env")) process.loadEnvFile(".env");
process.env.DATABASE_URL = testDatabaseUrl();
