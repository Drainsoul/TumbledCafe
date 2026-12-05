import { and, eq, isNull } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import { cafeTables, orderStatusEvents, orders, users, walletTransactions, type Fulfillment, type Order, type OrderStatus } from "@/lib/db/schema";
import { CASH_ROLES, KITCHEN_ROLES, MANAGEMENT_ROLES, hasRole, type Role } from "@/lib/auth/roles";
import { STATUS_LABELS, isActiveStatus, isHandOver, nextStatus, notificationFor, type NotificationChange } from "@/lib/orders/status";
import { restoreStockForOrder } from "./inventory";
import { addNotification } from "./notifications";
import { lockWallet } from "./wallet";

/** A signed-in staff member, as the server action read them from the session. */
export type Staff = { id: string; role: Role };

/** Who to tell about a committed change. Publish it only after the transaction has committed. */
export type OrderChange = {
  orderId: string;
  code: string;
  fulfillment: Fulfillment;
  customerId: string | null;
  guestToken: string | null;
  notified: boolean;
  restoredStock: boolean;
};

/** Expected refusals come back as data with a message safe to show; `change` is null when nothing was written. */
export type OpResult = { ok: true; change: OrderChange | null } | { ok: false; message: string; current?: OrderStatus };

export const OP_MESSAGES = {
  missing: "That order no longer exists.",
  stuck: "This order can't move on from here.",
  handOverRole: "Only a cashier can hand orders over.",
  payRole: "Only a cashier can take payments.",
  kitchenRole: "You don't have permission to do that.",
  collectFirst: "Collect the cash first.",
  notCash: "This order isn't waiting for cash.",
  notReady: "This order isn't ready yet.",
} as const;

export const moved = (code: string, status: OrderStatus) => `Order ${code} was already moved to ${STATUS_LABELS[status]}.`;

export const fail = (message: string, current?: OrderStatus): OpResult =>
  current ? { ok: false, message, current } : { ok: false, message };

export function changeOf(order: Order, notified: boolean, restoredStock = false): OrderChange {
  return { orderId: order.id, code: order.code, fulfillment: order.fulfillment, customerId: order.customerId, guestToken: order.guestToken, notified, restoredStock };
}

/** Lock the order row for the rest of the transaction. */
export async function lockOrder(tx: DbTx, orderId: string): Promise<Order | null> {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  return order ?? null;
}

async function tableNumber(tx: DbTx, tableId: string | null): Promise<number | null> {
  if (!tableId) return null;
  const [row] = await tx.select({ number: cafeTables.number }).from(cafeTables).where(eq(cafeTables.id, tableId));
  return row?.number ?? null;
}

/** Write a notification for the order's customer, if it has one and the change deserves it. */
export async function notifyCustomer(tx: DbTx, order: Order, change: NotificationChange): Promise<boolean> {
  if (!order.customerId) return false;
  const copy = notificationFor(change);
  if (!copy) return false;
  await addNotification(tx, { userId: order.customerId, orderId: order.id, ...copy });
  return true;
}

const unpaidCash = (order: Order) => order.paymentMethod === "cash" && order.paymentStatus === "unpaid";

/** Move the locked order one step on. Assumes the caller already checked `from` and the role. */
async function step(tx: DbTx, order: Order, to: OrderStatus, staff: Staff): Promise<OrderChange> {
  await tx.update(orders).set({ status: to }).where(eq(orders.id, order.id));
  await tx.insert(orderStatusEvents).values({ orderId: order.id, status: to, byUserId: staff.id });
  const notified = await notifyCustomer(tx, order, {
    kind: "status",
    to,
    code: order.code,
    fulfillment: order.fulfillment,
    tableNumber: await tableNumber(tx, order.tableId),
  });
  return changeOf(order, notified);
}

async function markPaid(tx: DbTx, order: Order, staff: Staff): Promise<void> {
  await tx.update(orders).set({ paymentStatus: "paid", paidAt: new Date(), paidById: staff.id }).where(eq(orders.id, order.id));
}

/**
 * Move an order one step forward. `from` is the status the tapping screen saw: if the order has
 * moved since (a double tap, a second tablet), nothing is written and the caller learns where it is.
 */
export async function advanceOrderStatus(db: Db, input: { orderId: string; from: OrderStatus }, staff: Staff): Promise<OpResult> {
  return db.transaction(async (tx): Promise<OpResult> => {
    const order = await lockOrder(tx, input.orderId);
    if (!order) return fail(OP_MESSAGES.missing);
    if (order.status !== input.from) return fail(moved(order.code, order.status), order.status);
    const to = nextStatus(order.fulfillment, order.status);
    if (!to) return fail(OP_MESSAGES.stuck);
    if (isHandOver(order.status)) {
      if (!hasRole(staff.role, CASH_ROLES)) return fail(OP_MESSAGES.handOverRole);
      if (unpaidCash(order)) return fail(OP_MESSAGES.collectFirst);
    } else if (!hasRole(staff.role, KITCHEN_ROLES)) {
      return fail(OP_MESSAGES.kitchenRole);
    }
    return { ok: true, change: await step(tx, order, to, staff) };
  });
}

/** A guest paid cash at the counter. Safe to repeat: an order already paid is left as it was. */
export async function markCashPaid(db: Db, orderId: string, staff: Staff): Promise<OpResult> {
  if (!hasRole(staff.role, CASH_ROLES)) return fail(OP_MESSAGES.payRole);
  return db.transaction(async (tx): Promise<OpResult> => {
    const order = await lockOrder(tx, orderId);
    if (!order) return fail(OP_MESSAGES.missing);
    if (order.paymentMethod !== "cash" || !isActiveStatus(order.status)) return fail(OP_MESSAGES.notCash);
    if (order.paymentStatus === "paid") return { ok: true, change: null };
    if (order.paymentStatus !== "unpaid") return fail(OP_MESSAGES.notCash);
    await markPaid(tx, order, staff);
    return { ok: true, change: changeOf(order, false) };
  });
}

/** Take the cash for a ready order and hand it over, both or neither. */
export async function collectAndHandOver(db: Db, input: { orderId: string }, staff: Staff): Promise<OpResult> {
  if (!hasRole(staff.role, CASH_ROLES)) return fail(OP_MESSAGES.handOverRole);
  return db.transaction(async (tx): Promise<OpResult> => {
    const order = await lockOrder(tx, input.orderId);
    if (!order) return fail(OP_MESSAGES.missing);
    if (order.status !== "ready") {
      return isActiveStatus(order.status) ? fail(OP_MESSAGES.notReady) : fail(moved(order.code, order.status), order.status);
    }
    if (!unpaidCash(order)) return fail(OP_MESSAGES.notCash);
    const to = nextStatus(order.fulfillment, order.status);
    if (!to) return fail(OP_MESSAGES.stuck);
    await markPaid(tx, order, staff);
    return { ok: true, change: await step(tx, order, to, staff) };
  });
}

// --- Cancel and refund ---------------------------------------------------------------------------

export type Canceller = { kind: "customer"; userId: string } | { kind: "guest"; token: string } | { kind: "staff"; staff: Staff };

export type CancelResult = OpResult & { refundedCents?: number };

export const CANCEL_MESSAGES = {
  reason: "Give a reason for cancelling.",
  started: "The kitchen has already started your order, so it can't be cancelled here. Ask at the counter.",
  guestPaid: "You've already paid, so ask at the counter to cancel.",
  baristaCash: "Ask a cashier to cancel: the cash needs handing back.",
  complete: "This order is already complete.",
  cancelled: "This order is already cancelled.",
  onTheWay: "This order is already on the way. Ask a manager to cancel it.",
} as const;

export const STAFF_REASON = { min: 3, max: 200 } as const;
const GUEST_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

async function findOrderId(db: Db, input: { orderId?: string; code?: string }, by: Canceller): Promise<string | null> {
  if (by.kind === "staff") return input.orderId ?? null;
  const where =
    by.kind === "customer"
      ? input.code
        ? and(eq(orders.code, input.code), eq(orders.customerId, by.userId))
        : null
      : GUEST_TOKEN.test(by.token)
        ? and(eq(orders.guestToken, by.token), isNull(orders.customerId))
        : null;
  if (!where) return null;
  const [row] = await db.select({ id: orders.id }).from(orders).where(where).limit(1);
  return row?.id ?? null;
}

/** Re-check who may cancel against the locked row. Returns a refusal message, or null when allowed. */
function cancelRefusal(order: Order, by: Canceller, reason: string | undefined): string | null {
  if (order.status === "cancelled") return CANCEL_MESSAGES.cancelled;
  if (order.status === "out_for_delivery") {
    // The food has left: only management may call it off (a rider who can't reach the customer).
    if (by.kind !== "staff") return CANCEL_MESSAGES.started;
    if (!hasRole(by.staff.role, MANAGEMENT_ROLES)) return CANCEL_MESSAGES.onTheWay;
    return !reason || reason.length < STAFF_REASON.min ? CANCEL_MESSAGES.reason : null;
  }
  if (!isActiveStatus(order.status)) return CANCEL_MESSAGES.complete;
  const paidCash = order.paymentMethod === "cash" && order.paymentStatus === "paid";
  if (by.kind === "staff") {
    if (!hasRole(by.staff.role, KITCHEN_ROLES)) return OP_MESSAGES.kitchenRole;
    if (!reason || reason.length < STAFF_REASON.min) return CANCEL_MESSAGES.reason;
    if (paidCash && !hasRole(by.staff.role, CASH_ROLES)) return CANCEL_MESSAGES.baristaCash;
    return null;
  }
  if (by.kind === "customer" && order.customerId !== by.userId) return OP_MESSAGES.missing;
  if (by.kind === "guest" && (order.customerId !== null || order.guestToken !== by.token)) return OP_MESSAGES.missing;
  if (order.status !== "placed") return CANCEL_MESSAGES.started;
  if (by.kind === "guest" && paidCash) return CANCEL_MESSAGES.guestPaid;
  return null;
}

/**
 * Cancel an order and give the money back, in one transaction.
 * Lock order: the order row, then the payer's user row (NO KEY UPDATE), then inventory items
 * (inside restoreStockForOrder). Stock comes back only when the kitchen hadn't started.
 * Callers must call `updateTag("menu")` after commit when `change.restoredStock` is true.
 */
export async function cancelOrder(db: Db, input: { orderId?: string; code?: string; reason?: string }, by: Canceller): Promise<CancelResult> {
  const reason = input.reason?.trim() || undefined;
  if (reason && reason.length > STAFF_REASON.max) return fail("Keep the reason under 200 characters.");
  const orderId = await findOrderId(db, input, by);
  if (!orderId) return fail(OP_MESSAGES.missing);
  const byUserId = by.kind === "customer" ? by.userId : by.kind === "staff" ? by.staff.id : null;

  return db.transaction(async (tx): Promise<CancelResult> => {
    const order = await lockOrder(tx, orderId);
    if (!order) return fail(OP_MESSAGES.missing);
    const refusal = cancelRefusal(order, by, reason);
    if (refusal) return fail(refusal);

    let refundedCents: number | undefined;
    let paymentStatus = order.paymentStatus;
    if (order.paymentStatus === "paid") {
      if (order.paymentMethod === "wallet" && order.customerId && order.totalCents > 0) {
        const balance = (await lockWallet(tx, order.customerId)) ?? 0;
        const balanceAfterCents = balance + order.totalCents;
        await tx.update(users).set({ walletBalanceCents: balanceAfterCents }).where(eq(users.id, order.customerId));
        await tx.insert(walletTransactions).values({
          userId: order.customerId,
          amountCents: order.totalCents,
          type: "refund",
          balanceAfterCents,
          orderId: order.id,
          note: `Refund for ${order.code}`,
          createdBy: byUserId,
        });
      }
      refundedCents = order.totalCents;
      paymentStatus = "refunded";
    }

    const restoredStock = order.status === "placed";
    if (restoredStock) await restoreStockForOrder(tx, order.id, byUserId);

    await tx
      .update(orders)
      .set({ status: "cancelled", paymentStatus, cancelReason: reason ?? null, cancelledById: byUserId, riderId: null, claimedAt: null })
      .where(eq(orders.id, order.id));
    await tx.insert(orderStatusEvents).values({ orderId: order.id, status: "cancelled", byUserId, note: reason ?? null });

    const selfCancel = by.kind === "customer";
    const notified =
      !selfCancel &&
      (await notifyCustomer(tx, order, {
        kind: "cancelled",
        code: order.code,
        reason: reason ?? "no reason given",
        refundCents: order.paymentMethod === "wallet" ? (refundedCents ?? null) : null,
      }));
    return { ok: true, change: changeOf(order, notified, restoredStock), refundedCents };
  });
}
