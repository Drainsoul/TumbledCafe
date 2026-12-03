import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, orderStatusEvents, orders } from "@/lib/db/schema";
import { advanceOrderStatus, collectAndHandOver, markCashPaid } from "@/lib/services/operations";
import { setupCafe, type Cafe } from "./helpers/cafe";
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

const row = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const events = async (id: string) => db.select().from(orderStatusEvents).where(eq(orderStatusEvents.orderId, id));
const notes = async () => db.select().from(notifications).orderBy(notifications.createdAt);

describe("advanceOrderStatus", () => {
  it("moves a customer's order through the kitchen and tells them each time", async () => {
    const order = await cafe.customerTableOrder();
    const started = await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.barista);
    expect(started).toMatchObject({ ok: true, change: { orderId: order.id, code: order.code, customerId: cafe.cara.id, guestToken: null, notified: true, restoredStock: false } });
    expect((await advanceOrderStatus(db, { orderId: order.id, from: "preparing" }, cafe.barista)).ok).toBe(true);
    expect((await row(order.id)).status).toBe("ready");
    expect((await events(order.id)).map((e) => [e.status, e.byUserId])).toEqual([
      ["placed", cafe.cara.id],
      ["preparing", cafe.barista.id],
      ["ready", cafe.barista.id],
    ]);
    expect((await notes()).map((n) => [n.userId, n.title, n.body])).toEqual([
      [cafe.cara.id, "We're making your order", `${order.code} is being prepared.`],
      [cafe.cara.id, "Your order is ready", `We're bringing ${order.code} to Table 2.`],
    ]);
  });

  it("refuses a stale tap without writing anything twice", async () => {
    const order = await cafe.customerTableOrder();
    await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.barista);
    const again = await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.cashier);
    expect(again).toEqual({ ok: false, message: `Order ${order.code} was already moved to Preparing.`, current: "preparing" });
    expect(await events(order.id)).toHaveLength(2);
    expect(await notes()).toHaveLength(1);
  });

  it("writes no notification for a guest's order, but reports the guest token", async () => {
    const order = await cafe.guestTableOrder();
    const result = await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.barista);
    expect(result).toMatchObject({ ok: true, change: { customerId: null, guestToken: order.guestToken, notified: false } });
    expect(await notes()).toEqual([]);
  });

  it("leaves handover to the cash roles", async () => {
    const order = await cafe.customerTableOrder();
    await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: order.id, from: "preparing" }, cafe.barista);
    expect(await advanceOrderStatus(db, { orderId: order.id, from: "ready" }, cafe.barista)).toEqual({
      ok: false,
      message: "Only a cashier can hand orders over.",
    });
    expect((await advanceOrderStatus(db, { orderId: order.id, from: "ready" }, cafe.cashier)).ok).toBe(true);
    expect((await row(order.id)).status).toBe("served");
    expect((await notes()).at(-1)?.title).toBe("Enjoy!");
  });

  it("hands a pickup order over as picked up", async () => {
    const order = await cafe.customerPickupOrder();
    for (const from of ["placed", "preparing", "ready"] as const) {
      expect((await advanceOrderStatus(db, { orderId: order.id, from }, cafe.cashier)).ok).toBe(true);
    }
    expect((await row(order.id)).status).toBe("picked_up");
  });

  it("won't hand over unpaid cash, and leaves ready deliveries for riders", async () => {
    const guest = await cafe.guestTableOrder();
    await advanceOrderStatus(db, { orderId: guest.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: guest.id, from: "preparing" }, cafe.barista);
    expect(await advanceOrderStatus(db, { orderId: guest.id, from: "ready" }, cafe.cashier)).toEqual({ ok: false, message: "Collect the cash first." });

    const delivery = await cafe.customerDeliveryOrder();
    await advanceOrderStatus(db, { orderId: delivery.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: delivery.id, from: "preparing" }, cafe.barista);
    expect(await advanceOrderStatus(db, { orderId: delivery.id, from: "ready" }, cafe.cashier)).toEqual({
      ok: false,
      message: "This order can't move on from here.",
    });
  });

  it("says so when the order doesn't exist", async () => {
    expect(await advanceOrderStatus(db, { orderId: crypto.randomUUID(), from: "placed" }, cafe.barista)).toEqual({
      ok: false,
      message: "That order no longer exists.",
    });
  });
});

describe("cash", () => {
  it("collects the cash and hands over in one go", async () => {
    const guest = await cafe.guestTableOrder();
    await advanceOrderStatus(db, { orderId: guest.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: guest.id, from: "preparing" }, cafe.barista);
    const result = await collectAndHandOver(db, { orderId: guest.id }, cafe.cashier);
    expect(result).toMatchObject({ ok: true, change: { guestToken: guest.guestToken } });
    const after = await row(guest.id);
    expect([after.status, after.paymentStatus, after.paidById]).toEqual(["served", "paid", cafe.cashier.id]);
    expect(after.paidAt).toBeInstanceOf(Date);
  });

  it("refuses collect-and-hand-over before the order is ready", async () => {
    const guest = await cafe.guestTableOrder();
    expect(await collectAndHandOver(db, { orderId: guest.id }, cafe.cashier)).toEqual({ ok: false, message: "This order isn't ready yet." });
    expect((await row(guest.id)).paymentStatus).toBe("unpaid");
  });

  it("marks cash paid once, and only for cash roles and cash orders", async () => {
    const guest = await cafe.guestTableOrder();
    expect(await markCashPaid(db, guest.id, cafe.barista)).toEqual({ ok: false, message: "Only a cashier can take payments." });
    const first = await markCashPaid(db, guest.id, cafe.cashier);
    expect(first).toMatchObject({ ok: true, change: { guestToken: guest.guestToken } });
    const paidAt = (await row(guest.id)).paidAt;
    expect(await markCashPaid(db, guest.id, cafe.cashier2)).toEqual({ ok: true, change: null });
    expect((await row(guest.id)).paidAt).toEqual(paidAt);
    expect((await row(guest.id)).paidById).toBe(cafe.cashier.id);

    const wallet = await cafe.customerTableOrder();
    expect(await markCashPaid(db, wallet.id, cafe.cashier)).toEqual({ ok: false, message: "This order isn't waiting for cash." });
  });
});
