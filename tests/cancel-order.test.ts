import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, orderStatusEvents, orders, stockMovements, walletTransactions } from "@/lib/db/schema";
import { takenSlotCounts } from "@/lib/services/checkout";
import { claimDelivery, pickUpDelivery } from "@/lib/services/delivery";
import { CANCEL_MESSAGES, advanceOrderStatus, cancelOrder, markCashPaid } from "@/lib/services/operations";
import { ENSAYMADA_CENTS, manila, setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  cafe = await setupCafe(db);
});
afterEach(async () => {
  await close();
});

const START = 1_000_000;
const row = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const refunds = async (orderId: string) =>
  db.select().from(walletTransactions).where(and(eq(walletTransactions.orderId, orderId), eq(walletTransactions.type, "refund")));
const cancelMovements = async (orderId: string) =>
  db.select().from(stockMovements).where(and(eq(stockMovements.orderId, orderId), eq(stockMovements.reason, "cancel")));
const startCooking = (id: string) => advanceOrderStatus(db, { orderId: id, from: "placed" }, cafe.barista);
const customer = () => ({ kind: "customer" as const, userId: cafe.cara.id });
const staff = (s: Cafe["barista"]) => ({ kind: "staff" as const, staff: s });

describe("customer cancel", () => {
  it("refunds a placed wallet order in full and puts the stock back", async () => {
    const order = await cafe.customerTableOrder();
    expect(await cafe.balance(cafe.cara.id)).toBe(START - ENSAYMADA_CENTS);
    expect(await cafe.stockLeft()).toBe(19);

    const result = await cancelOrder(db, { code: order.code, reason: "Changed my mind" }, customer());
    expect(result).toMatchObject({ ok: true, refundedCents: ENSAYMADA_CENTS, change: { restoredStock: true, notified: false, customerId: cafe.cara.id } });
    expect(await cafe.balance(cafe.cara.id)).toBe(START);
    const [refund] = await refunds(order.id);
    expect(refund).toMatchObject({ amountCents: ENSAYMADA_CENTS, balanceAfterCents: START, note: `Refund for ${order.code}`, createdBy: cafe.cara.id });
    expect(await cafe.stockLeft()).toBe(20);

    const after = await row(order.id);
    expect([after.status, after.paymentStatus, after.cancelReason, after.cancelledById]).toEqual(["cancelled", "refunded", "Changed my mind", cafe.cara.id]);
    const [event] = await db.select().from(orderStatusEvents).where(and(eq(orderStatusEvents.orderId, order.id), eq(orderStatusEvents.status, "cancelled")));
    expect(event.note).toBe("Changed my mind");
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("can't cancel someone else's order", async () => {
    const order = await cafe.customerTableOrder();
    expect(await cancelOrder(db, { code: order.code }, { kind: "customer", userId: cafe.ben.id })).toEqual({ ok: false, message: "That order no longer exists." });
    expect((await row(order.id)).status).toBe("placed");
  });

  it("refunds once however many times it's cancelled", async () => {
    const order = await cafe.customerTableOrder();
    expect((await cancelOrder(db, { code: order.code }, customer())).ok).toBe(true);
    expect(await cancelOrder(db, { code: order.code }, customer())).toEqual({ ok: false, message: "This order is already cancelled." });
    expect(await cancelOrder(db, { orderId: order.id, reason: "Duplicate order" }, staff(cafe.cashier))).toEqual({
      ok: false,
      message: "This order is already cancelled.",
    });
    expect(await refunds(order.id)).toHaveLength(1);
    expect(await cafe.balance(cafe.cara.id)).toBe(START);
  });

  it("can't cancel once the kitchen has started, and nothing changes", async () => {
    const order = await cafe.customerTableOrder();
    await startCooking(order.id);
    expect(await cancelOrder(db, { code: order.code }, customer())).toEqual({
      ok: false,
      message: "The kitchen has already started your order, so it can't be cancelled here. Ask at the counter.",
    });
    expect(await cafe.balance(cafe.cara.id)).toBe(START - ENSAYMADA_CENTS);
    expect(await cancelMovements(order.id)).toEqual([]);
  });

  it("frees the pickup slot", async () => {
    const at = manila("2026-12-03T10:00:00");
    const order = await cafe.customerPickupOrder(at);
    const count = async () => (await takenSlotCounts(db, at, new Date(at.getTime() + 1))).get(at.getTime()) ?? 0;
    expect(await count()).toBe(1);
    await cancelOrder(db, { code: order.code }, customer());
    expect(await count()).toBe(0);
  });
});

describe("staff cancel", () => {
  it("refunds a started order but keeps its ingredients used, and tells the customer", async () => {
    const order = await cafe.customerTableOrder();
    await startCooking(order.id);
    const result = await cancelOrder(db, { orderId: order.id, reason: "Out of an ingredient" }, staff(cafe.barista));
    expect(result).toMatchObject({ ok: true, refundedCents: ENSAYMADA_CENTS, change: { restoredStock: false, notified: true } });
    expect(await cafe.balance(cafe.cara.id)).toBe(START);
    expect(await cancelMovements(order.id)).toEqual([]);
    expect(await cafe.stockLeft()).toBe(19);
    const last = (await db.select().from(notifications).orderBy(notifications.createdAt)).at(-1);
    expect([last?.title, last?.body]).toEqual(["Order cancelled", `${order.code} was cancelled: Out of an ingredient. ₱95.00 is back in your wallet.`]);
  });

  it("needs a real reason", async () => {
    const order = await cafe.customerTableOrder();
    expect(await cancelOrder(db, { orderId: order.id, reason: "no" }, staff(cafe.cashier))).toEqual({ ok: false, message: "Give a reason for cancelling." });
    expect(await cancelOrder(db, { orderId: order.id }, staff(cafe.cashier))).toEqual({ ok: false, message: "Give a reason for cancelling." });
  });

  it("keeps baristas away from cash that needs handing back", async () => {
    const order = await cafe.guestTableOrder();
    await markCashPaid(db, order.id, cafe.cashier);
    expect(await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.barista))).toEqual({
      ok: false,
      message: "Ask a cashier to cancel: the cash needs handing back.",
    });
    const result = await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.cashier));
    expect(result).toMatchObject({ ok: true, refundedCents: ENSAYMADA_CENTS, change: { guestToken: order.guestToken, notified: false } });
    expect((await row(order.id)).paymentStatus).toBe("refunded");
  });

  it("can't cancel a finished order", async () => {
    const order = await cafe.customerTableOrder();
    for (const from of ["placed", "preparing", "ready"] as const) await advanceOrderStatus(db, { orderId: order.id, from }, cafe.cashier);
    expect(await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.cashier))).toEqual({
      ok: false,
      message: "This order is already complete.",
    });
  });
});

describe("guest cancel", () => {
  it("cancels an unpaid placed order by its private token", async () => {
    const order = await cafe.guestTableOrder();
    const result = await cancelOrder(db, {}, { kind: "guest", token: order.guestToken! });
    expect(result).toMatchObject({ ok: true, change: { guestToken: order.guestToken, restoredStock: true } });
    expect(result.ok && result.refundedCents).toBeFalsy();
    const after = await row(order.id);
    expect([after.status, after.paymentStatus, after.cancelledById]).toEqual(["cancelled", "unpaid", null]);
  });

  it("refuses a wrong token, and a guest who has already paid", async () => {
    const order = await cafe.guestTableOrder();
    expect(await cancelOrder(db, {}, { kind: "guest", token: "x".repeat(32) })).toEqual({ ok: false, message: "That order no longer exists." });
    await markCashPaid(db, order.id, cafe.cashier);
    expect(await cancelOrder(db, {}, { kind: "guest", token: order.guestToken! })).toEqual({
      ok: false,
      message: "You've already paid, so ask at the counter to cancel.",
    });
  });
});

describe("cancelling deliveries", () => {
  async function onTheWay() {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    return order;
  }

  it("a manager cancels an on-the-way delivery with a full refund and no stock back", async () => {
    const order = await onTheWay();
    const stock = await cafe.stockLeft();
    const result = await cancelOrder(db, { orderId: order.id, reason: "Rider couldn't reach the customer" }, staff(cafe.manager));
    expect(result).toMatchObject({ ok: true, refundedCents: ENSAYMADA_CENTS + 4900, change: { restoredStock: false, fulfillment: "delivery", notified: true } });
    const after = await row(order.id);
    expect([after.status, after.paymentStatus, after.riderId, after.claimedAt]).toEqual(["cancelled", "refunded", null, null]);
    expect(await cafe.balance(cafe.cara.id)).toBe(START);
    expect(await cafe.stockLeft()).toBe(stock);
    expect(await cancelMovements(order.id)).toEqual([]);
  });

  it("a rider or barista can't cancel an on-the-way order", async () => {
    const order = await onTheWay();
    expect(await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.barista))).toEqual({ ok: false, message: CANCEL_MESSAGES.onTheWay });
    expect(await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.cashier))).toEqual({ ok: false, message: CANCEL_MESSAGES.onTheWay });
    expect(await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.rider))).toEqual({ ok: false, message: CANCEL_MESSAGES.onTheWay });
    expect(CANCEL_MESSAGES.onTheWay).toBe("This order is already on the way. Ask a manager to cancel it.");
    expect((await row(order.id)).status).toBe("out_for_delivery");
  });

  it("a manager still needs a reason", async () => {
    const order = await onTheWay();
    expect(await cancelOrder(db, { orderId: order.id }, staff(cafe.manager))).toEqual({ ok: false, message: CANCEL_MESSAGES.reason });
  });

  it("the customer can't cancel an on-the-way order", async () => {
    const order = await onTheWay();
    expect(await cancelOrder(db, { code: order.code }, customer())).toEqual({ ok: false, message: CANCEL_MESSAGES.started });
  });

  it("a delivered order stays complete", async () => {
    const order = await onTheWay();
    await db.update(orders).set({ status: "delivered" }).where(eq(orders.id, order.id));
    expect(await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.manager))).toEqual({ ok: false, message: CANCEL_MESSAGES.complete });
  });

  it("cancelling a claimed ready delivery clears the rider", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect((await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, staff(cafe.cashier))).ok).toBe(true);
    const after = await row(order.id);
    expect([after.status, after.riderId, after.claimedAt]).toEqual(["cancelled", null, null]);
  });
});
