import "server-only";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { patchSchema, type PatchInput } from "@/lib/validation/master";
import { db } from "@/server/db";
import { tbGame, tbPatch } from "@/server/db/schema";
import { ServiceError, toServiceError } from "./errors";

/** Patch satu game, terbaru di atas, beserta jumlah produknya. */
export async function listPatches(gameId: number) {
  return db
    .select({
      patchId: tbPatch.patchId,
      gameId: tbPatch.gameId,
      version: tbPatch.version,
      startDate: tbPatch.startDate,
      endDate: tbPatch.endDate,
      isActive: tbPatch.isActive,
      productCount: sql<number>`(SELECT COUNT(*) FROM tb_product WHERE tb_product.patch_id = ${tbPatch.patchId})`.mapWith(
        Number,
      ),
      activeProductCount: sql<number>`(SELECT COUNT(*) FROM tb_product WHERE tb_product.patch_id = ${tbPatch.patchId} AND tb_product.is_active = 1)`.mapWith(
        Number,
      ),
    })
    .from(tbPatch)
    .where(eq(tbPatch.gameId, gameId))
    .orderBy(desc(tbPatch.startDate), desc(tbPatch.patchId));
}

export async function getPatch(patchId: number) {
  const [patch] = await db.select().from(tbPatch).where(eq(tbPatch.patchId, patchId)).limit(1);
  return patch ?? null;
}

export async function getActivePatch(gameId: number) {
  const [patch] = await db
    .select()
    .from(tbPatch)
    .where(and(eq(tbPatch.gameId, gameId), eq(tbPatch.isActive, 1)))
    .limit(1);
  return patch ?? null;
}

const duplicateMessage = (version: string) => `Versi ${version} sudah ada untuk game ini.`;

/**
 * Tambah patch. Jika game belum punya patch aktif, patch baru langsung aktif;
 * jika sudah, patch baru dibuat nonaktif (pergantian patch lewat rolling patch).
 */
export async function createPatch(gameId: number, input: PatchInput) {
  const data = patchSchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [game] = await tx.select({ gameId: tbGame.gameId }).from(tbGame).where(eq(tbGame.gameId, gameId)).for("update");
      if (!game) throw new ServiceError("Game tidak ditemukan.");
      const [active] = await tx
        .select({ patchId: tbPatch.patchId })
        .from(tbPatch)
        .where(and(eq(tbPatch.gameId, gameId), eq(tbPatch.isActive, 1)))
        .limit(1);
      const [result] = await tx.insert(tbPatch).values({ gameId, ...data, isActive: active ? 0 : 1 });
      return { patchId: result.insertId, isActive: !active };
    });
  } catch (err) {
    throw toServiceError(err, { duplicate: duplicateMessage(data.version) });
  }
}

export async function updatePatch(patchId: number, input: PatchInput) {
  const data = patchSchema.parse(input);
  try {
    const [result] = await db.update(tbPatch).set(data).where(eq(tbPatch.patchId, patchId));
    if (result.affectedRows === 0) throw new ServiceError("Patch tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, { duplicate: duplicateMessage(data.version) });
  }
}

/**
 * Jadikan patch ini satu-satunya patch aktif di game-nya.
 * Produk patch lain tidak diubah (pakai rolling patch untuk menyalin produk).
 */
export async function activatePatch(patchId: number) {
  await db.transaction(async (tx) => {
    const [patch] = await tx.select().from(tbPatch).where(eq(tbPatch.patchId, patchId)).for("update");
    if (!patch) throw new ServiceError("Patch tidak ditemukan.");
    await tx
      .update(tbPatch)
      .set({ isActive: 0 })
      .where(and(eq(tbPatch.gameId, patch.gameId), ne(tbPatch.patchId, patchId)));
    await tx.update(tbPatch).set({ isActive: 1 }).where(eq(tbPatch.patchId, patchId));
  });
}

export async function deactivatePatch(patchId: number) {
  const [result] = await db.update(tbPatch).set({ isActive: 0 }).where(eq(tbPatch.patchId, patchId));
  if (result.affectedRows === 0) throw new ServiceError("Patch tidak ditemukan.");
}

/** Hapus hanya jika belum ada produk yang memakai patch ini. */
export async function deletePatch(patchId: number) {
  try {
    const [result] = await db.delete(tbPatch).where(eq(tbPatch.patchId, patchId));
    if (result.affectedRows === 0) throw new ServiceError("Patch tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, { referenced: "Patch sudah dipakai produk. Tidak bisa dihapus." });
  }
}
