import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/session";
import { getGame } from "@/server/services/game";
import { getActivePatch } from "@/server/services/patch";
import { RollingWizard } from "./rolling-wizard";

export const metadata: Metadata = { title: "Rolling patch" };

export default async function RollingPatchPage({ params }: { params: Promise<{ gameId: string }> }) {
  await requireAdmin();
  const gameId = Number((await params).gameId);
  if (!Number.isInteger(gameId) || gameId <= 0) notFound();
  const game = await getGame(gameId);
  if (!game) notFound();
  const activePatch = await getActivePatch(gameId);

  return (
    <>
      <Link
        href={`/admin/master/games/${gameId}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> {game.gameName}
      </Link>
      <PageHeader
        title="Rolling patch"
        description={activePatch ? `${game.gameName} · patch aktif ${activePatch.version}` : game.gameName}
      />
      {activePatch ? (
        <RollingWizard
          gameId={gameId}
          oldPatch={{ patchId: activePatch.patchId, version: activePatch.version, startDate: activePatch.startDate }}
        />
      ) : (
        <Card className="p-8 text-center text-muted-foreground">
          Game ini belum punya patch aktif. Tambahkan patch dulu dari halaman game.
        </Card>
      )}
    </>
  );
}
