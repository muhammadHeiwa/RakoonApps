import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { gameSchema, type GameInput } from "@/lib/validation/master";
import { db } from "@/server/db";
import { tbCategory, tbGame, tbPatch } from "@/server/db/schema";
import { ServiceError, toServiceError } from "./errors";

export async function listGames() {
  const activePatch = db
    .select({ gameId: tbPatch.gameId, version: tbPatch.version })
    .from(tbPatch)
    .where(eq(tbPatch.isActive, 1))
    .as("active_patch");

  return db
    .select({
      gameId: tbGame.gameId,
      gameCode: tbGame.gameCode,
      gameName: tbGame.gameName,
      isActive: tbGame.isActive,
      createdAt: tbGame.createdAt,
      activePatch: activePatch.version,
      patchCount: sql<number>`(SELECT COUNT(*) FROM tb_patch WHERE tb_patch.game_id = ${tbGame.gameId})`.mapWith(Number),
      categoryCount: sql<number>`(SELECT COUNT(*) FROM tb_category WHERE tb_category.game_id = ${tbGame.gameId})`.mapWith(
        Number,
      ),
    })
    .from(tbGame)
    .leftJoin(activePatch, eq(activePatch.gameId, tbGame.gameId))
    .orderBy(desc(tbGame.isActive), asc(tbGame.gameName));
}

/** Daftar ringkas untuk pilihan game (dropdown). */
export async function listGameOptions() {
  return db
    .select({ gameId: tbGame.gameId, gameCode: tbGame.gameCode, gameName: tbGame.gameName, isActive: tbGame.isActive })
    .from(tbGame)
    .orderBy(desc(tbGame.isActive), asc(tbGame.gameName));
}

export async function getGame(gameId: number) {
  const [game] = await db.select().from(tbGame).where(eq(tbGame.gameId, gameId)).limit(1);
  return game ?? null;
}

export async function createGame(input: GameInput) {
  const data = gameSchema.parse(input);
  try {
    const [result] = await db.insert(tbGame).values(data);
    return result.insertId;
  } catch (err) {
    throw toServiceError(err, { duplicate: `Kode game ${data.gameCode} sudah dipakai.` });
  }
}

export async function updateGame(gameId: number, input: GameInput) {
  const data = gameSchema.parse(input);
  try {
    const [result] = await db.update(tbGame).set(data).where(eq(tbGame.gameId, gameId));
    if (result.affectedRows === 0) throw new ServiceError("Game tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, { duplicate: `Kode game ${data.gameCode} sudah dipakai.` });
  }
}

export async function setGameActive(gameId: number, active: boolean) {
  const [result] = await db
    .update(tbGame)
    .set({ isActive: active ? 1 : 0 })
    .where(eq(tbGame.gameId, gameId));
  if (result.affectedRows === 0) throw new ServiceError("Game tidak ditemukan.");
}

/** Hapus hanya jika game belum punya patch, kategori, atau order. */
export async function deleteGame(gameId: number) {
  const [used] = await db
    .select({ id: tbCategory.categoryId })
    .from(tbCategory)
    .where(eq(tbCategory.gameId, gameId))
    .limit(1);
  if (used) throw new ServiceError("Game sudah punya kategori. Nonaktifkan saja.");
  try {
    const [result] = await db.delete(tbGame).where(eq(tbGame.gameId, gameId));
    if (result.affectedRows === 0) throw new ServiceError("Game tidak ditemukan.");
  } catch (err) {
    throw toServiceError(err, { referenced: "Game sudah punya patch atau order. Nonaktifkan saja." });
  }
}
