import { ChevronRightIcon, PencilIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActiveBadge } from "@/components/active-badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateLabel } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { listGames } from "@/server/services/game";
import { deleteGameAction, setGameActiveAction } from "./actions";
import { GameFormDialog } from "./game-form-dialog";

export const metadata: Metadata = { title: "Game & patch" };

export default async function GamesPage() {
  await requireAdmin();
  const games = await listGames();

  return (
    <>
      <PageHeader
        title="Game & patch"
        description="Kelola game dan versi patch. Hanya satu patch aktif per game."
        actions={
          <GameFormDialog
            trigger={
              <Button>
                <PlusIcon /> Tambah game
              </Button>
            }
          />
        }
      />

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Nama game</TableHead>
              <TableHead>Patch aktif</TableHead>
              <TableHead className="text-right">Patch</TableHead>
              <TableHead className="text-right">Kategori</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {games.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  Belum ada game.
                </TableCell>
              </TableRow>
            ) : null}
            {games.map((game) => (
              <TableRow key={game.gameId}>
                <TableCell className="font-semibold">{game.gameCode}</TableCell>
                <TableCell>
                  <Link href={`/admin/master/games/${game.gameId}`} className="font-medium text-primary hover:underline">
                    {game.gameName}
                  </Link>
                </TableCell>
                <TableCell>{game.activePatch ?? <span className="text-muted-foreground">-</span>}</TableCell>
                <TableCell className="text-right tabular-nums">{game.patchCount}</TableCell>
                <TableCell className="text-right tabular-nums">{game.categoryCount}</TableCell>
                <TableCell>
                  <ActiveBadge active={game.isActive === 1} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateLabel(game.createdAt)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <GameFormDialog
                      game={game}
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${game.gameName}`}>
                          <PencilIcon />
                        </Button>
                      }
                    />
                    <ConfirmDialog
                      title={game.isActive ? "Nonaktifkan game?" : "Aktifkan game?"}
                      description={
                        game.isActive
                          ? `Semua produk ${game.gameName} tidak tampil di pricelist selama game nonaktif.`
                          : `${game.gameName} akan tampil lagi di pricelist.`
                      }
                      confirmLabel={game.isActive ? "Nonaktifkan" : "Aktifkan"}
                      onConfirm={setGameActiveAction.bind(null, game.gameId, game.isActive !== 1)}
                      trigger={
                        <Button variant="ghost" size="sm">
                          {game.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                      }
                    />
                    {game.patchCount === 0 && game.categoryCount === 0 ? (
                      <ConfirmDialog
                        destructive
                        title="Hapus game?"
                        description={`${game.gameName} akan dihapus permanen.`}
                        confirmLabel="Hapus"
                        onConfirm={deleteGameAction.bind(null, game.gameId)}
                        trigger={
                          <Button variant="ghost" size="sm" className="text-destructive">
                            Hapus
                          </Button>
                        }
                      />
                    ) : null}
                    <Button variant="ghost" size="icon-sm" asChild>
                      <Link href={`/admin/master/games/${game.gameId}`} aria-label={`Patch ${game.gameName}`}>
                        <ChevronRightIcon />
                      </Link>
                    </Button>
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
