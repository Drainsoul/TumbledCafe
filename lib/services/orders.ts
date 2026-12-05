import { and, asc, desc, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { cafeTables, orderItems, orderStatusEvents, orders, users, type Order, type OrderStatus } from "@/lib/db/schema";
import { DELIVERY_NOTES, firstName } from "@/lib/orders/status";

export type OrderView = {
  id: string;
  code: string;
  status: OrderStatus;
  channel: Order["channel"];
  fulfillment: Order["fulfillment"];
  tableNumber: number | null;
  pickupSlotAt: Date | null;
  deliveryAddress: string | null;
  contactPhone: string | null;
  notes: string | null;
  guestName: string | null;
  paymentMethod: Order["paymentMethod"];
  paymentStatus: Order["paymentStatus"];
  cancelReason: string | null;
  /** The delivery rider's first name, once someone has claimed it. Never their contact details. */
  riderFirstName: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  createdAt: Date;
  items: { productName: string; optionSummary: string; unitPriceCents: number; quantity: number; lineTotalCents: number }[];
  events: { status: OrderStatus; createdAt: Date }[];
};

export type OrderListRow = {
  code: string;
  status: OrderStatus;
  totalCents: number;
  fulfillment: Order["fulfillment"];
  createdAt: Date;
  itemCount: number;
};

const GUEST_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

async function view(db: Db, where: ReturnType<typeof and>): Promise<OrderView | null> {
  const [row] = await db
    .select({ order: orders, tableNumber: cafeTables.number, riderName: users.fullName })
    .from(orders)
    .leftJoin(cafeTables, eq(cafeTables.id, orders.tableId))
    .leftJoin(users, eq(users.id, orders.riderId))
    .where(where)
    .limit(1);
  if (!row) return null;
  const o = row.order;
  const [items, events] = await Promise.all([
    db
      .select({
        productName: orderItems.productName,
        optionSummary: orderItems.optionSummary,
        unitPriceCents: orderItems.unitPriceCents,
        quantity: orderItems.quantity,
        lineTotalCents: orderItems.lineTotalCents,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, o.id))
      .orderBy(asc(orderItems.productName)),
    db
      .select({ status: orderStatusEvents.status, createdAt: orderStatusEvents.createdAt })
      .from(orderStatusEvents)
      .where(
        and(
          eq(orderStatusEvents.orderId, o.id),
          // Claim/release history isn't a step. NULL notes need their own test: NULL NOT IN (...) is never true.
          or(isNull(orderStatusEvents.note), notInArray(orderStatusEvents.note, Object.values(DELIVERY_NOTES))),
        ),
      )
      .orderBy(asc(orderStatusEvents.createdAt)),
  ]);
  return {
    id: o.id,
    code: o.code,
    status: o.status,
    channel: o.channel,
    fulfillment: o.fulfillment,
    tableNumber: row.tableNumber,
    pickupSlotAt: o.pickupSlotAt,
    deliveryAddress: o.deliveryAddress,
    contactPhone: o.contactPhone,
    notes: o.notes,
    guestName: o.guestName,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    cancelReason: o.cancelReason,
    riderFirstName: firstName(row.riderName),
    subtotalCents: o.subtotalCents,
    deliveryFeeCents: o.deliveryFeeCents,
    totalCents: o.totalCents,
    createdAt: o.createdAt,
    items,
    events,
  };
}

/** An order as its own account sees it; null for anyone else, so a guessed code reveals nothing. */
export function getOrderForCustomer(db: Db, code: string, userId: string): Promise<OrderView | null> {
  return view(db, and(eq(orders.code, code), eq(orders.customerId, userId)));
}

/** A guest order by its private tracking token. Account orders are never found this way. */
export async function getOrderByGuestToken(db: Db, token: string): Promise<OrderView | null> {
  if (!GUEST_TOKEN.test(token)) return null;
  return view(db, and(eq(orders.guestToken, token), isNull(orders.customerId)));
}

export async function guestTokenExists(db: Db, token: string): Promise<boolean> {
  if (!GUEST_TOKEN.test(token)) return false;
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.guestToken, token), isNull(orders.customerId)))
    .limit(1);
  return rows.length > 0;
}

export async function listOrdersForCustomer(db: Db, userId: string, limit = 50): Promise<OrderListRow[]> {
  const rows = await db
    .select({
      id: orders.id,
      code: orders.code,
      status: orders.status,
      totalCents: orders.totalCents,
      fulfillment: orders.fulfillment,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(eq(orders.customerId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(limit);
  if (!rows.length) return [];
  const counts = await db
    .select({ orderId: orderItems.orderId, n: sql<number>`cast(sum(${orderItems.quantity}) as int)` })
    .from(orderItems)
    .where(inArray(orderItems.orderId, rows.map((r) => r.id)))
    .groupBy(orderItems.orderId);
  const byOrder = new Map(counts.map((c) => [c.orderId, Number(c.n)]));
  return rows.map(({ id, ...r }) => ({ ...r, itemCount: byOrder.get(id) ?? 0 }));
}
