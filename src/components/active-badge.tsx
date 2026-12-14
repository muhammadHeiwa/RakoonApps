import { Badge } from "@/components/ui/badge";

export function ActiveBadge({ active, activeLabel = "Aktif", inactiveLabel = "Nonaktif" }: { active: boolean; activeLabel?: string; inactiveLabel?: string }) {
  return <Badge variant={active ? "success" : "neutral"}>{active ? activeLabel : inactiveLabel}</Badge>;
}
