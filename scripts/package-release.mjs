// Menyusun folder release/ siap kirim ke VPS dari hasil `pnpm build` (output standalone).
// Pakai: pnpm build && pnpm release:package
//
// Isi: server Next.js + aset statis, skrip operasional beserta dependensinya, berkas deploy,
// migrasi, dan init-production.sql (skema tanpa DROP DATABASE dan tanpa data contoh).
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = "release";
const STANDALONE = ".next/standalone";
const SCRIPTS = ["cleanup-proofs.ts", "cancel-unpaid-orders.ts", "set-admin-password.mjs", "check-discord.mjs"];
const SCRIPT_DEPS = ["mysql2", "bcryptjs", "@discordjs/rest", "discord-api-types"];

if (!existsSync(`${STANDALONE}/server.js`)) {
  console.error("Belum ada hasil build. Jalankan `pnpm build` dulu.");
  process.exit(1);
}
rmSync(OUT, { recursive: true, force: true });

// 1. Aplikasi. `next build` ikut menyalin .env; secret tidak boleh masuk paket rilis.
cpSync(STANDALONE, OUT, {
  recursive: true,
  verbatimSymlinks: true,
  filter: (src) => !path.basename(src).startsWith(".env"),
});
cpSync(".next/static", `${OUT}/.next/static`, { recursive: true });
cpSync("public", `${OUT}/public`, { recursive: true });

// 2. Skrip operasional. Output standalone tidak menyediakan paket untuk skrip di luar Next,
//    jadi dependensinya disalin ke release/scripts/node_modules.
mkdirSync(`${OUT}/scripts/node_modules`, { recursive: true });
for (const file of SCRIPTS) cpSync(`scripts/${file}`, `${OUT}/scripts/${file}`);

const copied = new Map();
function copyPackage(name, fromDir) {
  // Cari seperti Node: naik dari folder pemanggil sampai ketemu node_modules/<name>.
  let dir = fromDir;
  while (!existsSync(path.join(dir, "node_modules", name, "package.json"))) {
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error(`Paket ${name} tidak ditemukan.`);
    dir = parent;
  }
  const source = realpathSync(path.join(dir, "node_modules", name));
  const { version, dependencies = {} } = JSON.parse(readFileSync(path.join(source, "package.json"), "utf8"));
  if (copied.has(name)) {
    if (copied.get(name) !== version) throw new Error(`Versi ${name} bentrok: ${copied.get(name)} dan ${version}.`);
    return;
  }
  copied.set(name, version);
  cpSync(source, `${OUT}/scripts/node_modules/${name}`, { recursive: true, dereference: true });
  for (const dep of Object.keys(dependencies)) copyPackage(dep, source);
}
for (const name of SCRIPT_DEPS) copyPackage(name, process.cwd());

// 3. Berkas deploy, migrasi, dan SQL awal untuk server.
cpSync("deploy", `${OUT}/deploy`, { recursive: true });
cpSync("database/migrations", `${OUT}/database/migrations`, { recursive: true });

const sql = readFileSync("database/db_toko_joki.sql", "utf8");
const dropLine = "DROP DATABASE IF EXISTS db_toko_joki;\n";
const sampleAt = sql.indexOf("--  5. SAMPLE DATA");
if (!sql.includes(dropLine) || sampleAt < 0) throw new Error("Format db_toko_joki.sql berubah; sesuaikan package-release.mjs.");
const schema = sql
  .slice(0, sql.lastIndexOf("-- ====", sampleAt))
  .replace(dropLine, "");
if (/^\s*(DROP|INSERT)\b/im.test(schema)) throw new Error("Skema produksi tidak boleh berisi DROP/INSERT.");
writeFileSync(
  `${OUT}/database/init-production.sql`,
  `-- Dibuat otomatis dari db_toko_joki.sql oleh scripts/package-release.mjs. Jangan diubah manual.
-- Hanya untuk server baru; gagal bila database db_toko_joki sudah ada.
${schema}
-- Akun awal belum bisa login sampai password diisi dengan scripts/set-admin-password.mjs.
INSERT INTO tb_admin (username, password_hash, admin_name, role) VALUES
('owner', '!', 'Pemilik Toko', 'owner'),
('admin', '!', 'Admin Utama', 'admin');
`,
);

console.log(`OK: ${OUT}/ siap (${copied.size} paket untuk skrip).`);
