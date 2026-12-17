import "server-only";
import type { APIApplicationCommandOptionChoice, APIEmbed } from "discord-api-types/v10";
import type { CatalogProduct } from "@/lib/catalog";
import { formatRupiah } from "@/lib/format";
import {
  getPricelistForCategory,
  listPricelistCategories,
  type PricelistCategory,
} from "@/server/services/discord-commands";
import { OPTION } from "../commands";
import { EMBED_COLOR, embedLength, FOOTER, LIMIT, siteUrl, truncate, type CommandContext, type CommandReply } from "./shared";

export const CATEGORY_NOT_FOUND = "Kategori tidak ditemukan. Pilih kategori dari daftar yang muncul saat mengetik.";
const MAX_CHOICES = 25;
const CHOICE_NAME_MAX = 100;

/** Nama pilihan: "Exploring", atau "Honkai: Star Rail · Exploring" bila ada lebih dari satu game aktif. */
function choiceName(category: PricelistCategory, multiGame: boolean) {
  return truncate(multiGame ? `${category.gameName} · ${category.categoryName}` : category.categoryName, CHOICE_NAME_MAX);
}

/** Autocomplete opsi kategori: kategori induk aktif yang cocok dengan teks yang sedang diketik. */
export async function pricelistAutocomplete(query: string): Promise<APIApplicationCommandOptionChoice<string>[]> {
  const categories = await listPricelistCategories();
  const multiGame = new Set(categories.map((c) => c.gameId)).size > 1;
  const needle = query.trim().toLowerCase();
  return categories
    .map((category) => ({ name: choiceName(category, multiGame), value: String(category.categoryId) }))
    .filter((choice) => choice.name.toLowerCase().includes(needle))
    .slice(0, MAX_CHOICES);
}

/** /pricelist kategori:<id> — balasan publik. */
export async function pricelistCommand(ctx: CommandContext): Promise<CommandReply> {
  const raw = ctx.options[OPTION.category] ?? "";
  const categoryId = /^\d{1,10}$/.test(raw) ? Number(raw) : null;
  const result = categoryId ? await getPricelistForCategory(categoryId) : null;
  if (!result) return { content: CATEGORY_NOT_FOUND };
  if (result.products.length === 0) return { content: "Belum ada produk aktif di kategori ini." };
  return buildPricelistReply(result.category, result.products, ctx.domainUrl);
}

function priceText(product: CatalogProduct): string {
  if (product.isManualPrice || product.price === null) return "Harga menyesuaikan";
  const per =
    product.progressTracking === "weekly" ? " / minggu" : product.unit === "day" ? " / hari" : "";
  const min =
    product.minQty > 1 ? ` (min. ${product.minQty} ${product.progressTracking === "weekly" ? "minggu" : product.unit === "day" ? "hari" : "item"})` : "";
  return `${formatRupiah(product.price)}${per}${min}`;
}

function productLine(product: CatalogProduct): string {
  const line = `• **${product.productName}**: ${priceText(product)}`;
  if (product.packageItems.length === 0) return line;
  const contents = product.packageItems
    .map((item) => `${item.productName}${item.qty > 1 ? ` ×${item.qty}${item.unit === "day" ? " hari" : ""}` : ""}`)
    .join(", ");
  return `${line}\n\u2003Isi: ${contents}`;
}

/**
 * Satu embed per jalur kategori (dipecah bila deskripsi > 4096). Bila melebihi 10 embed atau 6000 karakter,
 * sisanya tidak ditampilkan dan diganti link ke pricelist web.
 */
export function buildPricelistReply(
  category: PricelistCategory,
  products: CatalogProduct[],
  domainUrl: string | null,
): CommandReply {
  const groups = new Map<string, string[]>();
  for (const product of products) {
    const lines = groups.get(product.category) ?? [];
    lines.push(truncate(productLine(product), 1000));
    groups.set(product.category, lines);
  }

  const embeds: APIEmbed[] = [];
  let total = 0;
  let shown = 0;
  let truncated = false;
  const push = (embed: APIEmbed, count: number) => {
    const length = embedLength(embed);
    if (embeds.length >= LIMIT.embeds || total + length > LIMIT.total) return false;
    embeds.push(embed);
    total += length;
    shown += count;
    return true;
  };

  outer: for (const [path, lines] of groups) {
    let part: string[] = [];
    let partNo = 0;
    const flush = () => {
      if (part.length === 0) return true;
      const title = truncate(partNo === 0 ? path : `${path} (lanjutan)`, LIMIT.title);
      const ok = push({ title, description: part.join("\n"), color: EMBED_COLOR }, part.length);
      part = [];
      partNo += 1;
      return ok;
    };
    for (const line of lines) {
      if ([...part, line].join("\n").length > LIMIT.description && !flush()) {
        truncated = true;
        break outer;
      }
      part.push(line);
    }
    if (!flush()) {
      truncated = true;
      break;
    }
  }

  const url = siteUrl(domainUrl);
  const header = `**Pricelist ${category.gameName} · ${category.categoryName}**`;
  const more = products.length - shown;
  const tail = truncated
    ? url
      ? `\n${more} produk lainnya tidak muat di Discord. Lihat selengkapnya: ${url}`
      : `\n… dan ${more} produk lainnya.`
    : url
      ? `\nPricelist lengkap & simulasi harga: ${url}`
      : "";
  if (embeds.length > 0) embeds[embeds.length - 1]!.footer = FOOTER;
  return { content: `${header}${tail}`, embeds };
}
