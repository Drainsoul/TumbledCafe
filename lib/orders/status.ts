import type { Fulfillment, NotificationKind, OrderStatus } from "@/lib/db/schema";
import { formatPeso } from "@/lib/money";

/** Pure order-status rules, shared by the server and the staff screens. */

export const ACTIVE_STATUSES = ["placed", "preparing", "ready"] as const satisfies readonly OrderStatus[];
export type ActiveStatus = (typeof ACTIVE_STATUSES)[number];
export const FINISHED_STATUSES = ["picked_up", "served", "out_for_delivery", "delivered"] as const satisfies readonly OrderStatus[];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  preparing: "Preparing",
  ready: "Ready",
  out_for_delivery: "On the way",
  delivered: "Delivered",
  picked_up: "Picked up",
  served: "Served",
  cancelled: "Cancelled",
};

export const isActiveStatus = (status: OrderStatus): status is ActiveStatus => (ACTIVE_STATUSES as readonly string[]).includes(status);

/** The one step an order may take next, or null when staff can't move it (finished, cancelled, or a rider's job). */
export function nextStatus(fulfillment: Fulfillment, status: OrderStatus): OrderStatus | null {
  switch (status) {
    case "placed":
      return "preparing";
    case "preparing":
      return "ready";
    case "ready":
      if (fulfillment === "table") return "served";
      if (fulfillment === "delivery") return null; // Riders take it from here (M6).
      return "picked_up";
    default:
      return null;
  }
}

/** Moving on from ready hands the order to the customer. */
export const isHandOver = (from: OrderStatus) => from === "ready";

export type NotificationChange =
  | { kind: "status"; to: OrderStatus; code: string; fulfillment: Fulfillment; tableNumber: number | null }
  | { kind: "cancelled"; code: string; reason: string; refundCents: number | null }
  | { kind: "paid"; code: string; amountCents: number };

export type NotificationCopy = { kind: NotificationKind; title: string; body: string };

function readyBody(code: string, fulfillment: Fulfillment, tableNumber: number | null): string {
  switch (fulfillment) {
    case "table":
      return tableNumber ? `We're bringing ${code} to Table ${tableNumber}.` : `We're bringing ${code} to your table.`;
    case "delivery":
      return `${code} is waiting for a rider.`;
    default:
      return `Pick up ${code} at the counter.`;
  }
}

/** What to tell a signed-in customer about a change, or null when the change isn't worth a notification. */
export function notificationFor(change: NotificationChange): NotificationCopy | null {
  if (change.kind === "paid") {
    return { kind: "paid", title: "Paid at the counter", body: `${formatPeso(change.amountCents)} from your wallet for ${change.code}.` };
  }
  if (change.kind === "cancelled") {
    const refund = change.refundCents ? ` ${formatPeso(change.refundCents)} is back in your wallet.` : "";
    return { kind: "cancelled", title: "Order cancelled", body: `${change.code} was cancelled: ${change.reason}.${refund}` };
  }
  switch (change.to) {
    case "preparing":
      return { kind: "status", title: "We're making your order", body: `${change.code} is being prepared.` };
    case "ready":
      return { kind: "status", title: "Your order is ready", body: readyBody(change.code, change.fulfillment, change.tableNumber) };
    case "picked_up":
    case "served":
      return { kind: "status", title: "Enjoy!", body: `${change.code} is complete.` };
    default:
      return null;
  }
}
