// Mendaftarkan slash command Discord ke server toko (cakupan guild, langsung aktif).
// Pemakaian (dari folder proyek): node --env-file=.env scripts/register-commands.mjs
// Butuh: DISCORD_BOT_TOKEN, DISCORD_APPLICATION_ID, DISCORD_GUILD_ID. Token tidak pernah ditampilkan.
// Definisi command diambil dari src/server/discord/commands.ts (Node menjalankan .ts lewat type stripping),
// jadi sama persis dengan yang dipakai handler. PUT menimpa semua command guild dengan daftar ini.
import { COMMAND_DEFINITIONS } from "../src/server/discord/commands.ts";

const { DISCORD_BOT_TOKEN, DISCORD_APPLICATION_ID, DISCORD_GUILD_ID } = process.env;
const missing = Object.entries({ DISCORD_BOT_TOKEN, DISCORD_APPLICATION_ID, DISCORD_GUILD_ID })
  .filter(([, value]) => !value)
  .map(([name]) => name);
if (missing.length > 0) {
  console.error(`Isi dulu di .env: ${missing.join(", ")}`);
  process.exit(1);
}

const response = await fetch(
  `https://discord.com/api/v10/applications/${DISCORD_APPLICATION_ID}/guilds/${DISCORD_GUILD_ID}/commands`,
  {
    method: "PUT",
    headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(COMMAND_DEFINITIONS),
  },
);

if (!response.ok) {
  const detail = await response.json().catch(() => null);
  const hints = {
    401: "Token bot salah (DISCORD_BOT_TOKEN).",
    403: "Bot belum diundang ke server dengan scope applications.commands, atau APPLICATION_ID tidak cocok dengan token.",
    404: "DISCORD_APPLICATION_ID atau DISCORD_GUILD_ID salah.",
  };
  console.error(`Gagal mendaftarkan command (HTTP ${response.status}). ${hints[response.status] ?? ""}`);
  // Detail error Discord (berisi nama field yang salah, bukan token).
  if (detail) console.error(JSON.stringify(detail, null, 2));
  process.exit(1);
}

const registered = await response.json();
console.log(`Berhasil: ${registered.length} command terdaftar di server.`);
for (const command of registered) console.log(`  /${command.name} — ${command.description}`);
