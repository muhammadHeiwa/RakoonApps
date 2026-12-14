"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import {
  PATCH_VERSION_RE,
  type GameInput,
  type PatchInput,
  type RollingPatchInput,
} from "@/lib/validation/master";
import { adminAction } from "@/server/action";
import { executeRolling, previewRolling, type RollingResult } from "@/server/services/rolling-patch";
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

// ------------------------------------------------------------------ rolling patch
export type RollingPreviewItem = {
  productId: number;
  productName: string;
  newName: string;
  serviceType: "one_time" | "duration" | "package";
  unit: "item" | "day";
  price: string | null;
  isManualPrice: number;
  categoryName: string;
};

export async function previewRollingAction(
  oldPatchId: number,
  newVersion: string,
): Promise<ActionResult<RollingPreviewItem[]>> {
  return adminAction(async () => {
    const version = z
      .string()
      .trim()
      .regex(PATCH_VERSION_RE, "Versi berformat angka, mis. 4.9.")
      .parse(newVersion);
    const { products } = await previewRolling(idSchema.parse(oldPatchId), version);
    return { ok: true, data: products };
  });
}

export async function executeRollingAction(input: RollingPatchInput): Promise<ActionResult<RollingResult>> {
  return adminAction(async () => {
    const result = await executeRolling(input);
    const patch = await getPatch(result.newPatchId);
    revalidateGames(patch?.gameId);
    return {
      ok: true,
      message: `Rolling selesai: ${result.copied} produk disalin, ${result.packageItemsCopied} isi paket disalin.`,
      data: result,
    };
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
