/**
 * Definisi slash command Discord (satu sumber untuk handler dan scripts/register-commands.mjs).
 *
 * File ini sengaja berupa data murni: tanpa alias `@/`, tanpa "server-only", dan hanya sintaks
 * TypeScript yang bisa dihapus (type stripping), supaya bisa diimpor langsung oleh Node.
 * Nilai angka mengikuti Discord API v10: type 1 = CHAT_INPUT, option type 3 = STRING.
 * Command didaftarkan per guild (DISCORD_GUILD_ID), jadi hanya muncul di server toko dan langsung aktif.
 */
import type { RESTPutAPIApplicationGuildCommandsJSONBody } from "discord-api-types/v10";

export const COMMAND = {
  checkOrder: "cek-pesanan",
  pricelist: "pricelist",
  progress: "progres",
  gacha: "gacha",
} as const;

export type CommandName = (typeof COMMAND)[keyof typeof COMMAND];

export const OPTION = {
  orderCode: "kode",
  category: "kategori",
} as const;


export const COMMAND_DEFINITIONS = [
  {
    type: 1,
    name: COMMAND.checkOrder,
    description: "Lihat status pesanan kamu",
    options: [
      {
        type: 3,
        name: OPTION.orderCode,
        description: "Kode pesanan, mis. KRD20261213001ANB9P",
        required: true,
        min_length: 5,
        max_length: 30,
      },
    ],
  },
  {
    type: 1,
    name: COMMAND.pricelist,
    description: "Lihat daftar harga per kategori",
    options: [
      {
        type: 3,
        name: OPTION.category,
        description: "Kategori layanan",
        required: true,
        autocomplete: true,
      },
    ],
  },
  {
    type: 1,
    name: COMMAND.progress,
    description: "Lihat progres joki harian/mingguan akun di tiket ini",
  },
  {
    type: 1,
    name: COMMAND.gacha,
    description: "Mini game: tarik gacha dan dapatkan gambar acak",
  },
] satisfies RESTPutAPIApplicationGuildCommandsJSONBody;
