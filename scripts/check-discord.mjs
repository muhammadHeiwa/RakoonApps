// Cek konfigurasi Discord (HANYA MEMBACA): token, server, kategori tiket, role admin, izin bot.
// Tidak membuat channel dan tidak mengirim pesan. Token tidak pernah dicetak.
// Pakai: pnpm discord:check
import { DiscordAPIError, REST } from "@discordjs/rest";
import { ChannelType, PermissionFlagsBits, Routes } from "discord-api-types/v10";

const env = process.env;
const required = ["DISCORD_BOT_TOKEN", "DISCORD_GUILD_ID", "DISCORD_TICKET_CATEGORY_ID", "DISCORD_ADMIN_ROLE_ID"];
const missing = required.filter((name) => !env[name]);
if (missing.length) {
  console.error(`Belum diisi di .env: ${missing.join(", ")}`);
  process.exit(1);
}

const rest = new REST({ version: "10", timeout: 15_000 }).setToken(env.DISCORD_BOT_TOKEN);
const guildId = env.DISCORD_GUILD_ID;
let failed = false;
const ok = (msg) => console.log(`OK    ${msg}`);
const fail = (msg) => {
  failed = true;
  console.log(`GAGAL ${msg}`);
};
const describe = (err) => (err instanceof DiscordAPIError ? `${err.status} kode ${err.code}: ${err.message}` : String(err?.message ?? err));

try {
  const bot = await rest.get(Routes.user());
  ok(`Token valid, bot: ${bot.username} (${bot.id})`);

  const guild = await rest.get(Routes.guild(guildId));
  ok(`Server: ${guild.name}`);

  const roles = await rest.get(Routes.guildRoles(guildId));
  const adminRole = roles.find((role) => role.id === env.DISCORD_ADMIN_ROLE_ID);
  if (adminRole) ok(`Role admin: ${adminRole.name}`);
  else fail("DISCORD_ADMIN_ROLE_ID tidak ditemukan di server.");

  try {
    const category = await rest.get(Routes.channel(env.DISCORD_TICKET_CATEGORY_ID));
    if (category.type !== ChannelType.GuildCategory) fail(`DISCORD_TICKET_CATEGORY_ID menunjuk "${category.name}", tetapi itu bukan kategori.`);
    else if (category.guild_id !== guildId) fail("Kategori tiket bukan milik server DISCORD_GUILD_ID.");
    else ok(`Kategori tiket: ${category.name}`);
  } catch (err) {
    fail(`Kategori tiket tidak bisa dibaca bot (${describe(err)}).`);
  }

  const member = await rest.get(Routes.guildMember(guildId, bot.id));
  const everyone = roles.find((role) => role.id === guildId);
  let perms = BigInt(everyone?.permissions ?? 0);
  for (const role of roles) if (member.roles.includes(role.id)) perms |= BigInt(role.permissions);
  const isAdmin = (perms & PermissionFlagsBits.Administrator) !== 0n;
  const needed = {
    ManageChannels: PermissionFlagsBits.ManageChannels,
    ViewChannel: PermissionFlagsBits.ViewChannel,
    SendMessages: PermissionFlagsBits.SendMessages,
    ReadMessageHistory: PermissionFlagsBits.ReadMessageHistory,
  };
  const lacking = Object.entries(needed).filter(([, flag]) => !isAdmin && (perms & flag) === 0n).map(([name]) => name);
  if (lacking.length) fail(`Izin bot di level server kurang: ${lacking.join(", ")}`);
  else ok(`Izin bot cukup${isAdmin ? " (Administrator)" : ""}: ${Object.keys(needed).join(", ")}`);
} catch (err) {
  fail(describe(err));
}

console.log(failed ? "\nAda masalah konfigurasi. Perbaiki lalu jalankan lagi." : "\nKonfigurasi Discord siap.");
process.exit(failed ? 1 : 0);
