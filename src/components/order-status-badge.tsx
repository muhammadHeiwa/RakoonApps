import { Badge } from "@/components/ui/badge";
import { DETAIL_STATUS_META, ORDER_STATUS_META, type DetailStatus, type OrderStatus } from "@/lib/status";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function DetailStatusBadge({ status }: { status: DetailStatus }) {
  const meta = DETAIL_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
