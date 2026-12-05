import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, orderStatusEvents, orders, users } from "@/lib/db/schema";
import { claimDelivery, markDelivered, pickUpDelivery, releaseDelivery } from "@/lib/services/delivery";
import { advanceOrderStatus, cancelOrder } from "@/lib/services/operations";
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
const events = async (id: string) =>
  db.select().from(orderStatusEvents).where(eq(orderStatusEvents.orderId, id)).orderBy(orderStatusEvents.createdAt);
const notes = async () => db.select().from(notifications).orderBy(notifications.createdAt);

describe("claimDelivery", () => {
  it("claims a ready delivery", async () => {
    const order = await cafe.readyDeliveryOrder();
    const before = (await notes()).length;
    const result = await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect(result).toMatchObject({ ok: true, change: { orderId: order.id, fulfillment: "delivery", notified: false } });
    const after = await row(order.id);
    expect(after.riderId).toBe(cafe.rider.id);
    expect(after.claimedAt).toBeInstanceOf(Date);
    expect(after.status).toBe("ready");
    const claim = (await events(order.id)).filter((e) => e.note === "claimed");
    expect(claim.map((e) => [e.status, e.byUserId])).toEqual([["ready", cafe.rider.id]]);
    expect(await notes()).toHaveLength(before);
  });

  it("second claim loses and names the holder", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await claimDelivery(db, { orderId: order.id }, cafe.rider2)).toEqual({
      ok: false,
      message: `Order ${order.code} was already claimed by Rex.`,
    });
    expect((await row(order.id)).riderId).toBe(cafe.rider.id);
  });

  it("claiming twice is a no-op", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await claimDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: true, change: null });
    expect((await events(order.id)).filter((e) => e.note === "claimed")).toHaveLength(1);
  });

  it("refuses orders that aren't ready", async () => {
    const order = await cafe.customerDeliveryOrder();
    await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.barista);
    expect(await claimDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: false, message: "This order isn't ready yet." });
    expect((await row(order.id)).riderId).toBeNull();
  });

  it("refuses non-delivery orders", async () => {
    const order = await cafe.customerTableOrder();
    await advanceOrderStatus(db, { orderId: order.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: order.id, from: "preparing" }, cafe.barista);
    expect(await claimDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: false, message: "This isn't a delivery order." });
    expect(await pickUpDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: false, message: "This isn't a delivery order." });
  });

  it("refuses a barista", async () => {
    const order = await cafe.readyDeliveryOrder();
    expect(await claimDelivery(db, { orderId: order.id }, cafe.barista)).toEqual({ ok: false, message: "You don't have permission to do that." });
  });

  it("refuses a rider who was deactivated or moved off riding after their request began", async () => {
    // The session said "rider" when the request started; the database has changed since.
    const order = await cafe.readyDeliveryOrder();
    await db.update(users).set({ isActive: false }).where(eq(users.id, cafe.rider.id));
    expect(await claimDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: false, message: "You don't have permission to do that." });
    await db.update(users).set({ isActive: true, role: "cashier" }).where(eq(users.id, cafe.rider.id));
    expect(await claimDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: false, message: "You don't have permission to do that." });
    expect((await row(order.id)).riderId).toBeNull();
  });

  it("refuses a missing order", async () => {
    expect(await claimDelivery(db, { orderId: crypto.randomUUID() }, cafe.rider)).toEqual({ ok: false, message: "That order no longer exists." });
  });
});

describe("releaseDelivery", () => {
  it("lets the holder release it", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    const result = await releaseDelivery(db, { orderId: order.id }, cafe.rider);
    expect(result).toMatchObject({ ok: true, change: { orderId: order.id, notified: false } });
    const after = await row(order.id);
    expect([after.riderId, after.claimedAt, after.status]).toEqual([null, null, "ready"]);
    expect((await events(order.id)).filter((e) => e.note === "released").map((e) => e.byUserId)).toEqual([cafe.rider.id]);
  });

  it("lets a manager release another rider's claim", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect((await releaseDelivery(db, { orderId: order.id }, cafe.manager)).ok).toBe(true);
    expect((await row(order.id)).riderId).toBeNull();
  });

  it("refuses another rider", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await releaseDelivery(db, { orderId: order.id }, cafe.rider2)).toEqual({ ok: false, message: "Another rider has this delivery." });
    expect((await row(order.id)).riderId).toBe(cafe.rider.id);
  });

  it("refuses once it's on the way", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await releaseDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({
      ok: false,
      message: `Order ${order.code} was already moved to On the way.`,
      current: "out_for_delivery",
    });
  });
});

describe("pickUpDelivery and markDelivered", () => {
  it("picks up and delivers, telling the customer each time", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    const before = (await notes()).length;

    const picked = await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    expect(picked).toMatchObject({ ok: true, change: { fulfillment: "delivery", customerId: cafe.cara.id, notified: true } });
    expect((await row(order.id)).status).toBe("out_for_delivery");

    const delivered = await markDelivered(db, { orderId: order.id }, cafe.rider);
    expect(delivered).toMatchObject({ ok: true, change: { notified: true } });
    expect((await row(order.id)).status).toBe("delivered");

    const steps = (await events(order.id)).filter((e) => e.note === null).map((e) => [e.status, e.byUserId]);
    expect(steps.slice(-2)).toEqual([
      ["out_for_delivery", cafe.rider.id],
      ["delivered", cafe.rider.id],
    ]);
    expect((await notes()).slice(before).map((n) => [n.userId, n.title, n.body])).toEqual([
      [cafe.cara.id, "On the way", `Rex is bringing ${order.code} to you.`],
      [cafe.cara.id, "Delivered", `${order.code} was delivered. Enjoy!`],
    ]);
  });

  it("pick up needs a claim", async () => {
    const order = await cafe.readyDeliveryOrder();
    expect(await pickUpDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({ ok: false, message: "Claim this order first." });
  });

  it("only the holder picks up", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await pickUpDelivery(db, { orderId: order.id }, cafe.rider2)).toEqual({ ok: false, message: "Another rider has this delivery." });
    expect(await pickUpDelivery(db, { orderId: order.id }, cafe.manager)).toEqual({ ok: false, message: "Another rider has this delivery." });
  });

  it("a stale second pick up is refused", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    const countEvents = (await events(order.id)).length;
    const countNotes = (await notes()).length;
    expect(await pickUpDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({
      ok: false,
      message: `Order ${order.code} was already moved to On the way.`,
      current: "out_for_delivery",
    });
    expect(await events(order.id)).toHaveLength(countEvents);
    expect(await notes()).toHaveLength(countNotes);
  });

  it("can't deliver before pick up", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await markDelivered(db, { orderId: order.id }, cafe.rider)).toEqual({
      ok: false,
      message: `Order ${order.code} was already moved to Ready.`,
      current: "ready",
    });
  });

  it("a manager can mark another rider's delivery delivered, another rider can't", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    expect(await markDelivered(db, { orderId: order.id }, cafe.rider2)).toEqual({ ok: false, message: "Another rider has this delivery." });
    expect((await markDelivered(db, { orderId: order.id }, cafe.manager)).ok).toBe(true);
    const last = (await events(order.id)).at(-1);
    expect([last?.status, last?.byUserId]).toEqual(["delivered", cafe.manager.id]);
  });

  it("pick up after cancel is refused", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect((await cancelOrder(db, { orderId: order.id, reason: "Customer asked" }, { kind: "staff", staff: cafe.cashier })).ok).toBe(true);
    expect(await pickUpDelivery(db, { orderId: order.id }, cafe.rider)).toEqual({
      ok: false,
      message: `Order ${order.code} was already moved to Cancelled.`,
      current: "cancelled",
    });
  });
});
