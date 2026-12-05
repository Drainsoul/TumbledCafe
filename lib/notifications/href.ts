import type { NotificationKind } from "@/lib/db/schema";

/** Where tapping a notification goes: its order, the wallet for top-ups, or nowhere. */
export function notificationHref(n: { kind: NotificationKind; orderCode: string | null }): string | null {
  if (n.kind === "wallet") return "/wallet";
  return n.orderCode ? `/orders/${n.orderCode}` : null;
}
