import type { Fulfillment, Order } from "@/lib/db/schema";
import type { ActiveStatus } from "./status";

/** One card on the kitchen board. JSON-ready (dates as ISO strings) and free of personal details. */
export type KitchenOrder = {
  id: string;
  code: string;
  status: ActiveStatus;
  fulfillment: Fulfillment;
  tableNumber: number | null;
  pickupSlotAt: string | null;
  /** When the kitchen should start a scheduled pickup: the slot minus the prep lead. */
  dueAt: string | null;
  displayName: string;
  createdAt: string;
  notes: string | null;
  paymentMethod: Order["paymentMethod"];
  paymentStatus: Order["paymentStatus"];
  totalCents: number;
  items: { name: string; optionSummary: string; quantity: number }[];
  /** First name of the rider who claimed a ready delivery, else null. */
  riderName: string | null;
};

export const LANES = ["later", "new", "preparing", "ready"] as const;
export type Lane = (typeof LANES)[number];
export type Lanes = Record<Lane, KitchenOrder[]>;

const byCreated = (a: KitchenOrder, b: KitchenOrder) => a.createdAt.localeCompare(b.createdAt) || a.code.localeCompare(b.code);
const bySlot = (a: KitchenOrder, b: KitchenOrder) => (a.pickupSlotAt ?? "").localeCompare(b.pickupSlotAt ?? "") || byCreated(a, b);

/** Sort cards into lanes. Placed scheduled pickups wait in Later until their prep time. */
export function assignLanes(orders: KitchenOrder[], now: Date): Lanes {
  const lanes: Lanes = { later: [], new: [], preparing: [], ready: [] };
  const nowMs = now.getTime();
  for (const order of orders) {
    if (order.status === "placed") {
      const waiting = order.dueAt !== null && Date.parse(order.dueAt) > nowMs;
      lanes[waiting ? "later" : "new"].push(order);
    } else {
      lanes[order.status].push(order);
    }
  }
  lanes.later.sort(bySlot);
  lanes.new.sort(byCreated);
  lanes.preparing.sort(byCreated);
  lanes.ready.sort(byCreated);
  return lanes;
}
