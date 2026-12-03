import type { KitchenOrder } from "@/lib/orders/lanes";

/** Optimistic moves the board is still waiting on, by order id. */
export type Pending = Map<string, { status: KitchenOrder["status"] } | { removed: true }>;

/**
 * Lay in-flight taps over fetched data, so a refresh that left the server before the tap
 * committed can't put the card back where it was.
 */
export function applyPending(orders: KitchenOrder[], pending: Pending): KitchenOrder[] {
  if (pending.size === 0) return orders;
  const out: KitchenOrder[] = [];
  for (const order of orders) {
    const move = pending.get(order.id);
    if (!move) out.push(order);
    else if ("status" in move) out.push({ ...order, status: move.status });
  }
  return out;
}
