import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import { orderStatusEvents, orders, users, type Order } from "@/lib/db/schema";
import { MANAGEMENT_ROLES, RIDER_ROLES, hasRole } from "@/lib/auth/roles";
import { DELIVERY_NOTES, firstName } from "@/lib/orders/status";
import { OP_MESSAGES, changeOf, fail, lockOrder, moved, notifyCustomer, type OpResult, type OrderChange, type Staff } from "./operations";

/**
 * The rider's job. "Claimed" isn't a status: a claimed order is still `ready`, with `rider_id`
 * set. Every rule is checked against the locked order row, so two riders can't both win a claim.
 */

export const DELIVERY_MESSAGES = {
  notDelivery: "This isn't a delivery order.",
  claimFirst: "Claim this order first.",
  notYours: "Another rider has this delivery.",
  claimedBy: (code: string, name: string) => `Order ${code} was already claimed by ${name}.`,
} as const;

type Input = { orderId: string };
type Checked = { order: Order; actor: Staff } | { refusal: OpResult };

/**
 * Lock the actor's own user row (FOR SHARE), then the order, and check the role, the fulfillment
 * and the status every rider action shares. The user lock conflicts with the NO KEY UPDATE a
 * manager's deactivation or role change takes, so a claim can't slip in while that change is
 * committing: whichever goes second sees the other's result. User row before order, on every
 * path, so there's no lock cycle with releaseRiderWork (user, then that rider's orders).
 * Known edge: a rider claiming their own order while management cancels it can deadlock with
 * cancelOrder (order, then payer); Postgres aborts one side and nothing is written.
 */
async function lockDelivery(tx: DbTx, orderId: string, staff: Staff, status: Order["status"]): Promise<Checked> {
  if (!hasRole(staff.role, RIDER_ROLES)) return { refusal: fail(OP_MESSAGES.kitchenRole) };
  const [me] = await tx.select({ role: users.role, isActive: users.isActive }).from(users).where(eq(users.id, staff.id)).for("share");
  if (!me?.isActive || !hasRole(me.role, RIDER_ROLES)) return { refusal: fail(OP_MESSAGES.kitchenRole) };
  const actor: Staff = { id: staff.id, role: me.role };
  const order = await lockOrder(tx, orderId);
  if (!order) return { refusal: fail(OP_MESSAGES.missing) };
  if (order.fulfillment !== "delivery") return { refusal: fail(DELIVERY_MESSAGES.notDelivery) };
  if (order.status === "placed" || order.status === "preparing") return { refusal: fail(OP_MESSAGES.notReady) };
  if (order.status !== status) return { refusal: fail(moved(order.code, order.status), order.status) };
  return { order, actor };
}

async function riderFirstName(tx: DbTx, riderId: string): Promise<string | null> {
  const [row] = await tx.select({ fullName: users.fullName }).from(users).where(eq(users.id, riderId));
  return firstName(row?.fullName ?? null);
}

/** Holder-only, unless management may step in for this action. */
function holderRefusal(order: Order, staff: Staff, managementMayAct: boolean): OpResult | null {
  if (!order.riderId) return fail(DELIVERY_MESSAGES.claimFirst);
  if (order.riderId === staff.id) return null;
  if (managementMayAct && hasRole(staff.role, MANAGEMENT_ROLES)) return null;
  return fail(DELIVERY_MESSAGES.notYours);
}

export async function claimDelivery(db: Db, input: Input, staff: Staff): Promise<OpResult> {
  return db.transaction(async (tx): Promise<OpResult> => {
    const checked = await lockDelivery(tx, input.orderId, staff, "ready");
    if ("refusal" in checked) return checked.refusal;
    const { order } = checked;
    if (order.riderId === staff.id) return { ok: true, change: null };
    if (order.riderId) return fail(DELIVERY_MESSAGES.claimedBy(order.code, (await riderFirstName(tx, order.riderId)) ?? "another rider"));
    await tx.update(orders).set({ riderId: staff.id, claimedAt: new Date() }).where(eq(orders.id, order.id));
    await tx.insert(orderStatusEvents).values({ orderId: order.id, status: "ready", byUserId: staff.id, note: DELIVERY_NOTES.claimed });
    return { ok: true, change: changeOf(order, false) };
  });
}

/** Give a claimed order back before pick up. Management may free an order an absent rider holds. */
export async function releaseDelivery(db: Db, input: Input, staff: Staff): Promise<OpResult> {
  return db.transaction(async (tx): Promise<OpResult> => {
    const checked = await lockDelivery(tx, input.orderId, staff, "ready");
    if ("refusal" in checked) return checked.refusal;
    const { order, actor } = checked;
    const refusal = holderRefusal(order, actor, true);
    if (refusal) return refusal;
    await tx.update(orders).set({ riderId: null, claimedAt: null }).where(eq(orders.id, order.id));
    await tx.insert(orderStatusEvents).values({ orderId: order.id, status: "ready", byUserId: staff.id, note: DELIVERY_NOTES.released });
    return { ok: true, change: changeOf(order, false) };
  });
}

async function move(db: Db, input: Input, staff: Staff, from: "ready" | "out_for_delivery", managementMayAct: boolean): Promise<OpResult> {
  const to = from === "ready" ? "out_for_delivery" : "delivered";
  return db.transaction(async (tx): Promise<OpResult> => {
    const checked = await lockDelivery(tx, input.orderId, staff, from);
    if ("refusal" in checked) return checked.refusal;
    const { order, actor } = checked;
    const refusal = holderRefusal(order, actor, managementMayAct);
    if (refusal) return refusal;
    await tx.update(orders).set({ status: to }).where(eq(orders.id, order.id));
    await tx.insert(orderStatusEvents).values({ orderId: order.id, status: to, byUserId: staff.id });
    const notified = await notifyCustomer(tx, order, {
      kind: "status",
      to,
      code: order.code,
      fulfillment: order.fulfillment,
      tableNumber: null,
      riderName: await riderFirstName(tx, order.riderId!),
    });
    return { ok: true, change: changeOf(order, notified) };
  });
}

/** The holder takes the bag from the counter: ready → on the way. */
export const pickUpDelivery = (db: Db, input: Input, staff: Staff) => move(db, input, staff, "ready", false);

/** The holder (or management, to close a stuck delivery) hands it over: on the way → delivered. */
export const markDelivered = (db: Db, input: Input, staff: Staff) => move(db, input, staff, "out_for_delivery", true);

/**
 * Hand back everything a rider holds, before they're deactivated or moved to another role.
 * Decides on locked rows in one query, so a pickup committing meanwhile can't be missed:
 * refuses while any delivery is on the way, otherwise releases the claimed ready ones.
 */
export async function releaseRiderWork(
  tx: DbTx,
  riderId: string,
  actor: Staff,
): Promise<{ ok: true; changes: OrderChange[] } | { ok: false; count: number }> {
  const held = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.riderId, riderId), inArray(orders.status, ["ready", "out_for_delivery"])))
    .orderBy(asc(orders.id))
    .for("update");
  const onTheWay = held.filter((o) => o.status === "out_for_delivery").length;
  if (onTheWay > 0) return { ok: false, count: onTheWay };
  const changes: OrderChange[] = [];
  for (const order of held) {
    await tx.update(orders).set({ riderId: null, claimedAt: null }).where(eq(orders.id, order.id));
    await tx.insert(orderStatusEvents).values({ orderId: order.id, status: "ready", byUserId: actor.id, note: DELIVERY_NOTES.released });
    changes.push(changeOf(order, false));
  }
  return { ok: true, changes };
}
