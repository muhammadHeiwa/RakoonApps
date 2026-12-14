// Mengisi password admin/owner (hash bcrypt) langsung ke tb_admin.
// Pemakaian: pnpm admin:set-password <username>
// Password diketik saat diminta (tidak tampil, tidak masuk riwayat shell, tidak di-log).
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { createInterface } from "node:readline";

const username = process.argv[2];
if (!username) {
  console.error("Pemakaian: pnpm admin:set-password <username>");
  process.exit(1);
}

// Bila stdin bukan terminal (mis. di-pipe), baca baris apa adanya.
const pipedLines = process.stdin.isTTY
  ? null
  : (await new Promise((resolve) => {
      let data = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", (chunk) => (data += chunk));
      process.stdin.on("end", () => resolve(data));
    }))
      .split(/\r?\n/);

function askHidden(question) {
  if (pipedLines) return Promise.resolve(pipedLines.shift() ?? "");
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.startsWith(question)) process.stdout.write(question);
      else if (s.includes("\n") || s.includes("\r")) process.stdout.write("\n");
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

const password = await askHidden(`Password baru untuk "${username}": `);
if (password.length < 8) {
  console.error("Password minimal 8 karakter.");
  process.exit(1);
}
const confirm = await askHidden("Ulangi password: ");
if (confirm !== password) {
  console.error("Password tidak sama.");
  process.exit(1);
}

const conn = await mysql.createConnection({ uri: process.env.DATABASE_URL });
try {
  const hash = await bcrypt.hash(password, 12);
  const [result] = await conn.execute(
    "UPDATE tb_admin SET tb_admin.password_hash = ? WHERE tb_admin.username = ?",
    [hash, username],
  );
  if (result.affectedRows === 0) {
    console.error(`Admin "${username}" tidak ditemukan.`);
    process.exitCode = 1;
  } else {
    console.log(`Password "${username}" berhasil diperbarui.`);
  }
} finally {
  await conn.end();
}
