import { ArrowLeftIcon, PencilIcon, PlusIcon, RefreshCwIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActiveBadge } from "@/components/active-badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateLabel } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { getGame } from "@/server/services/game";
import { listPatches } from "@/server/services/patch";
import { deletePatchAction, setPatchActiveAction } from "../actions";
import { PatchFormDialog } from "./patch-form-dialog";

export const metadata: Metadata = { title: "Patch" };

export default async function GamePatchesPage({ params }: { params: Promise<{ gameId: string }> }) {
  await requireAdmin();
  const gameId = Number((await params).gameId);
  if (!Number.isInteger(gameId) || gameId <= 0) notFound();
  const game = await getGame(gameId);
  if (!game) notFound();
  const patches = await listPatches(gameId);
  const activePatch = patches.find((patch) => patch.isActive === 1);

  return (
    <>
      <Link
        href="/admin/master/games"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Game & patch
      </Link>
      <PageHeader
        title={`${game.gameName} (${game.gameCode})`}
        description={
          activePatch
            ? `Patch aktif: ${activePatch.version}. Gunakan Rolling patch saat berganti patch.`
            : "Belum ada patch aktif."
        }
        actions={
          <>
            {activePatch ? (
              <Button variant="outline-primary" asChild>
                <Link href={`/admin/master/games/${gameId}/rolling`}>
                  <RefreshCwIcon /> Rolling patch
                </Link>
              </Button>
            ) : null}
            <PatchFormDialog
              gameId={gameId}
              trigger={
                <Button>
                  <PlusIcon /> Tambah patch
                </Button>
              }
            />
          </>
        }
      />

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Versi</TableHead>
              <TableHead>Mulai</TableHead>
              <TableHead>Selesai</TableHead>
              <TableHead className="text-right">Produk aktif / total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {patches.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Belum ada patch.
                </TableCell>
              </TableRow>
            ) : null}
            {patches.map((patch) => (
              <TableRow key={patch.patchId}>
                <TableCell className="font-semibold">{patch.version}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDateLabel(patch.startDate)}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {patch.endDate ? formatDateLabel(patch.endDate) : <span className="text-muted-foreground">-</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {patch.activeProductCount} / {patch.productCount}
                </TableCell>
                <TableCell>
                  <ActiveBadge active={patch.isActive === 1} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <PatchFormDialog
                      gameId={gameId}
                      patch={patch}
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Ubah patch ${patch.version}`}>
                          <PencilIcon />
                        </Button>
                      }
                    />
                    <ConfirmDialog
                      title={patch.isActive ? `Nonaktifkan patch ${patch.version}?` : `Jadikan ${patch.version} patch aktif?`}
                      description={
                        patch.isActive ? (
                          "Produk yang terikat patch ini tidak tampil di pricelist selama patch nonaktif."
                        ) : (
                          <>
                            Patch aktif lain di game ini akan dinonaktifkan. Produk <b>tidak</b> disalin. Untuk
                            berganti patch sekaligus menyalin produk, pakai <b>Rolling patch</b>.
                          </>
                        )
                      }
                      confirmLabel={patch.isActive ? "Nonaktifkan" : "Jadikan aktif"}
                      onConfirm={setPatchActiveAction.bind(null, patch.patchId, patch.isActive !== 1)}
                      trigger={
                        <Button variant="ghost" size="sm">
                          {patch.isActive ? "Nonaktifkan" : "Jadikan aktif"}
                        </Button>
                      }
                    />
                    {patch.productCount === 0 ? (
                      <ConfirmDialog
                        destructive
                        title={`Hapus patch ${patch.version}?`}
                        description="Patch akan dihapus permanen."
                        confirmLabel="Hapus"
                        onConfirm={deletePatchAction.bind(null, patch.patchId)}
                        trigger={
                          <Button variant="ghost" size="sm" className="text-destructive">
                            Hapus
                          </Button>
                        }
                      />
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
