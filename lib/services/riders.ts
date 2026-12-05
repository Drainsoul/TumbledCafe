import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db";
import { orderItems, orderStatusEvents, orders, users, type Order } from "@/lib/db/schema";
import { MANAGEMENT_ROLES, hasRole } from "@/lib/auth/roles";
import { addressFirstLine, firstName } from "@/lib/orders/status";
import type { Staff } from "./operations";

/** One delivery on the rider screen. JSON-ready; the full address and phone only for whoever may need them. */
export type RiderCard = {
  id: string;
  code: string;
  status: "ready" | "out_for_delivery";
  /** The customer's first name. */
  displayName: string;
  addressLine: string;
  items: { name: string; optionSummary: string; quantity: number }[];
  readyAt: string | null;
  leftAt: string | null;
  riderId: string | null;
  riderName: string | null;
  paymentMethod: Order["paymentMethod"];
  paymentStatus: Order["paymentStatus"];
  totalCents: number;
  /** Only on the viewer's own deliveries, or for management. */
  detail: { address: string; contactPhone: string | null; notes: string | null } | null;
};

export type RiderBoard = {
  now: string;
  claimable: RiderCard[];
  mine: RiderCard[];
  /** Deliveries other riders hold. Always empty for riders. */
  others: RiderCard[];
  viewer: { id: string; canManage: boolean };
};

const customers = alias(users, "customers");
const riders = alias(users, "riders");

const byTime = (a: string | null, b: string | null) => (a ?? "").localeCompare(b ?? "");

export async function listRiderBoard(db: Db, viewer: Staff): Promise<RiderBoard> {
  const canManage = hasRole(viewer.role, MANAGEMENT_ROLES);
  const rows = await db
    .select({
      id: orders.id,
      code: orders.code,
      status: orders.status,
      deliveryAddress: orders.deliveryAddress,
      contactPhone: orders.contactPhone,
      notes: orders.notes,
      riderId: orders.riderId,
      riderName: riders.fullName,
      customerName: customers.fullName,
      paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus,
      totalCents: orders.totalCents,
    })
    .from(orders)
    .leftJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(riders, eq(riders.id, orders.riderId))
    .where(and(eq(orders.fulfillment, "delivery"), inArray(orders.status, ["ready", "out_for_delivery"])))
    .orderBy(asc(orders.createdAt));

  const visible = rows.filter((r) => !r.riderId || r.riderId === viewer.id || canManage);
  const board: RiderBoard = { now: new Date().toISOString(), claimable: [], mine: [], others: [], viewer: { id: viewer.id, canManage } };
  if (visible.length === 0) return board;

  const ids = visible.map((r) => r.id);
  const [items, steps] = await Promise.all([
    db
      .select({ orderId: orderItems.orderId, name: orderItems.productName, optionSummary: orderItems.optionSummary, quantity: orderItems.quantity })
      .from(orderItems)
      .where(inArray(orderItems.orderId, ids))
      .orderBy(asc(orderItems.productName)),
    db
      .select({ orderId: orderStatusEvents.orderId, status: orderStatusEvents.status, createdAt: orderStatusEvents.createdAt })
      .from(orderStatusEvents)
      .where(and(inArray(orderStatusEvents.orderId, ids), inArray(orderStatusEvents.status, ["ready", "out_for_delivery"]), isNull(orderStatusEvents.note)))
      .orderBy(asc(orderStatusEvents.createdAt)),
  ]);
  const itemsByOrder = new Map<string, RiderCard["items"]>();
  for (const { orderId, ...item } of items) itemsByOrder.set(orderId, [...(itemsByOrder.get(orderId) ?? []), item]);
  const firstAt = (orderId: string, status: string) => steps.find((s) => s.orderId === orderId && s.status === status)?.createdAt.toISOString() ?? null;

  for (const r of visible) {
    const mayDetail = r.riderId === viewer.id || (canManage && r.riderId !== null);
    const card: RiderCard = {
      id: r.id,
      code: r.code,
      status: r.status as RiderCard["status"],
      displayName: firstName(r.customerName) ?? "Customer",
      addressLine: addressFirstLine(r.deliveryAddress ?? ""),
      items: itemsByOrder.get(r.id) ?? [],
      readyAt: firstAt(r.id, "ready"),
      leftAt: firstAt(r.id, "out_for_delivery"),
      riderId: r.riderId,
      riderName: firstName(r.riderName),
      paymentMethod: r.paymentMethod,
      paymentStatus: r.paymentStatus,
      totalCents: r.totalCents,
      detail: mayDetail ? { address: r.deliveryAddress ?? "", contactPhone: r.contactPhone, notes: r.notes } : null,
    };
    if (!r.riderId) board.claimable.push(card);
    else if (r.riderId === viewer.id) board.mine.push(card);
    else board.others.push(card);
  }

  board.claimable.sort((a, b) => byTime(a.readyAt, b.readyAt));
  const onTheWayFirst = (a: RiderCard, b: RiderCard) =>
    a.status === b.status ? byTime(a.readyAt, b.readyAt) : a.status === "out_for_delivery" ? -1 : 1;
  board.mine.sort(onTheWayFirst);
  board.others.sort(onTheWayFirst);
  return board;
}
