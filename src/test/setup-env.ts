import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { testDatabaseUrl } from "./test-db";

// Semua tes memakai database tes, tidak pernah database development.
if (existsSync(".env")) process.loadEnvFile(".env");
process.env.DATABASE_URL = testDatabaseUrl();
// File bukti hasil tes ditulis ke folder sementara, bukan storage/ milik dev.
process.env.PROOF_STORAGE_DIR = path.join(tmpdir(), "rakoonapps-test-proofs");
