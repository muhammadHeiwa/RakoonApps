"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/native-select";

export function GameSwitcher({
  games,
  gameId,
}: {
  games: { gameId: number; gameName: string; isActive: number }[];
  gameId: number;
}) {
  const router = useRouter();
  return (
    <NativeSelect
      value={gameId}
      onChange={(e) => router.push(`/admin/master/products?game=${e.target.value}`)}
      className="w-auto min-w-48"
      aria-label="Pilih game"
    >
      {games.map((game) => (
        <option key={game.gameId} value={game.gameId}>
          {game.gameName}
          {game.isActive ? "" : " (nonaktif)"}
        </option>
      ))}
    </NativeSelect>
  );
}
