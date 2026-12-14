"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { GameInput, PatchInput } from "@/lib/validation/master";
import { adminAction } from "@/server/action";
import { createGame, deleteGame, setGameActive, updateGame } from "@/server/services/game";
import {
  activatePatch,
  createPatch,
  deactivatePatch,
  deletePatch,
  getPatch,
  updatePatch,
} from "@/server/services/patch";

const idSchema = z.number().int().positive();

function revalidateGames(gameId?: number) {
  revalidatePath("/admin/master/games");
  if (gameId) revalidatePath(`/admin/master/games/${gameId}`);
  revalidatePath("/admin/master/products");
}

// ------------------------------------------------------------------ game
export async function createGameAction(input: GameInput): Promise<ActionResult<number>> {
  return adminAction(async () => {
    const gameId = await createGame(input);
    revalidateGames();
    return { ok: true, message: "Game ditambahkan.", data: gameId };
  });
}

export async function updateGameAction(gameId: number, input: GameInput): Promise<ActionResult> {
  return adminAction(async () => {
    await updateGame(idSchema.parse(gameId), input);
    revalidateGames(gameId);
    return { ok: true, message: "Game diperbarui." };
  });
}

export async function setGameActiveAction(gameId: number, active: boolean): Promise<ActionResult> {
  return adminAction(async () => {
    await setGameActive(idSchema.parse(gameId), z.boolean().parse(active));
    revalidateGames(gameId);
    return { ok: true, message: active ? "Game diaktifkan." : "Game dinonaktifkan." };
  });
}

export async function deleteGameAction(gameId: number): Promise<ActionResult> {
  return adminAction(async () => {
    await deleteGame(idSchema.parse(gameId));
    revalidateGames();
    return { ok: true, message: "Game dihapus." };
  });
}

// ------------------------------------------------------------------ patch
export async function createPatchAction(gameId: number, input: PatchInput): Promise<ActionResult> {
  return adminAction(async () => {
    const { isActive } = await createPatch(idSchema.parse(gameId), input);
    revalidateGames(gameId);
    return {
      ok: true,
      message: isActive ? "Patch ditambahkan dan langsung aktif." : "Patch ditambahkan (nonaktif).",
    };
  });
}

export async function updatePatchAction(patchId: number, input: PatchInput): Promise<ActionResult> {
  return adminAction(async () => {
    await updatePatch(idSchema.parse(patchId), input);
    const patch = await getPatch(patchId);
    revalidateGames(patch?.gameId);
    return { ok: true, message: "Patch diperbarui." };
  });
}

export async function setPatchActiveAction(patchId: number, active: boolean): Promise<ActionResult> {
  return adminAction(async () => {
    idSchema.parse(patchId);
    if (z.boolean().parse(active)) await activatePatch(patchId);
    else await deactivatePatch(patchId);
    const patch = await getPatch(patchId);
    revalidateGames(patch?.gameId);
    return { ok: true, message: active ? "Patch dijadikan patch aktif." : "Patch dinonaktifkan." };
  });
}

export async function deletePatchAction(patchId: number): Promise<ActionResult> {
  return adminAction(async () => {
    const patch = await getPatch(idSchema.parse(patchId));
    await deletePatch(patchId);
    revalidateGames(patch?.gameId);
    return { ok: true, message: "Patch dihapus." };
  });
}
