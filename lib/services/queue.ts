import { asc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db";
import { cafeTables, orderItems, orders, users, type StoreSettings } from "@/lib/db/schema";
import type { KitchenOrder } from "@/lib/orders/lanes";
import { ACTIVE_STATUSES, firstName, type ActiveStatus } from "@/lib/orders/status";

const riders = alias(users, "riders");

/** Every order the kitchen still has to deal with, as board cards. Never includes addresses, phones or emails. */
export async function listKitchenOrders(db: Db, settings: Pick<StoreSettings, "prepLeadMinutes">): Promise<KitchenOrder[]> {
  const rows = await db
    .select({
      id: orders.id,
      code: orders.code,
      status: orders.status,
      fulfillment: orders.fulfillment,
      tableNumber: cafeTables.number,
      pickupSlotAt: orders.pickupSlotAt,
      guestName: orders.guestName,
      customerName: users.fullName,
      createdAt: orders.createdAt,
      notes: orders.notes,
      paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus,
      totalCents: orders.totalCents,
      riderName: riders.fullName,
    })
    .from(orders)
    .leftJoin(cafeTables, eq(cafeTables.id, orders.tableId))
    .leftJoin(users, eq(users.id, orders.customerId))
    .leftJoin(riders, eq(riders.id, orders.riderId))
    .where(inArray(orders.status, [...ACTIVE_STATUSES]))
    .orderBy(asc(orders.createdAt));
  if (rows.length === 0) return [];

  const items = await db
    .select({ orderId: orderItems.orderId, name: orderItems.productName, optionSummary: orderItems.optionSummary, quantity: orderItems.quantity })
    .from(orderItems)
    .where(inArray(orderItems.orderId, rows.map((r) => r.id)))
    .orderBy(asc(orderItems.productName));
  const itemsByOrder = new Map<string, KitchenOrder["items"]>();
  for (const { orderId, ...item } of items) {
    const list = itemsByOrder.get(orderId) ?? [];
    list.push(item);
    itemsByOrder.set(orderId, list);
  }

  const leadMs = settings.prepLeadMinutes * 60_000;
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    status: r.status as ActiveStatus,
    fulfillment: r.fulfillment,
    tableNumber: r.tableNumber,
    pickupSlotAt: r.pickupSlotAt?.toISOString() ?? null,
    dueAt: r.pickupSlotAt ? new Date(r.pickupSlotAt.getTime() - leadMs).toISOString() : null,
    displayName: r.guestName ?? firstName(r.customerName) ?? "Guest",
    createdAt: r.createdAt.toISOString(),
    notes: r.notes,
    paymentMethod: r.paymentMethod,
    paymentStatus: r.paymentStatus,
    totalCents: r.totalCents,
    items: itemsByOrder.get(r.id) ?? [],
    riderName: firstName(r.riderName),
  }));
}
