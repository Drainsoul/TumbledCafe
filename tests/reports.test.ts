import { eq, inArray } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { orders, stockMovements } from "@/lib/db/schema";
import { daysOf, parseRange, rangeBounds, type ReportRange } from "@/lib/reports/range";
import { recordMovement } from "@/lib/services/inventory";
import { advanceOrderStatus, cancelOrder, markCashPaid } from "@/lib/services/operations";
import { salesByDay, stockUsage, topProducts } from "@/lib/services/reports";
import { movementInputSchema } from "@/lib/validation/inventory";
import { ENSAYMADA_CENTS, setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

const TODAY = { year: 2026, month: 12, day: 5 };

describe("parseRange", () => {
  it("defaults to the last 7 days ending today", () => {
    expect(parseRange({}, TODAY)).toEqual({ from: { year: 2026, month: 11, day: 29 }, to: TODAY, preset: "7d" });
    expect(parseRange({ preset: "today" }, TODAY)).toMatchObject({ from: TODAY, to: TODAY, preset: "today" });
    expect(parseRange({ preset: "30d" }, TODAY)).toMatchObject({ from: { year: 2026, month: 11, day: 6 }, preset: "30d" });
  });
  it("takes a custom range and refuses bad ones", () => {
    expect(parseRange({ preset: "custom", from: "2026-12-01", to: "2026-12-03" }, TODAY)).toMatchObject({
      from: { year: 2026, month: 12, day: 1 },
      to: { year: 2026, month: 12, day: 3 },
      preset: "custom",
    });
    expect(parseRange({ preset: "custom", from: "2026-12-03", to: "2026-12-01" }, TODAY)).toMatchObject({ preset: "7d", message: "Pick valid dates." });
    expect(parseRange({ preset: "custom", from: "junk", to: "2026-12-01" }, TODAY)).toMatchObject({ preset: "7d", message: "Pick valid dates." });
    expect(parseRange({ preset: "custom", from: "2026-09-01", to: "2026-12-02" }, TODAY)).toMatchObject({ preset: "7d", message: "Pick a range of up to 92 days." });
  });
  it("turns the range into store-time bounds and a day list", () => {
    const range: ReportRange = { from: TODAY, to: TODAY, preset: "today" };
    const { start, end } = rangeBounds(range, "Asia/Manila");
    expect([start.toISOString(), end.toISOString()]).toEqual(["2026-12-04T16:00:00.000Z", "2026-12-05T16:00:00.000Z"]);
    expect(daysOf({ from: { year: 2026, month: 11, day: 30 }, to: { year: 2026, month: 12, day: 2 }, preset: "custom" })).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
});

describe("reports", () => {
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

  const RANGE: ReportRange = { from: { year: 2026, month: 12, day: 4 }, to: TODAY, preset: "custom" };
  const at = (id: string, iso: string) => db.update(orders).set({ createdAt: new Date(iso) }).where(eq(orders.id, id));

  it("buckets by Manila date, zero-fills days and sums delivery fees", async () => {
    const early = await cafe.customerTableOrder(); // wallet, paid
    const delivery = await cafe.customerDeliveryOrder();
    await at(early.id, "2026-12-04T23:30:00Z"); // 7:30 AM on 5 Dec in Manila
    await at(delivery.id, "2026-12-05T03:00:00Z");
    expect(await salesByDay(db, RANGE)).toEqual([
      { day: "2026-12-04", orders: 0, salesCents: 0, deliveryFeeCents: 0 },
      { day: "2026-12-05", orders: 2, salesCents: ENSAYMADA_CENTS * 2 + 4900, deliveryFeeCents: 4900 },
    ]);
  });

  it("counts only paid, uncancelled orders", async () => {
    const refunded = await cafe.customerTableOrder();
    await cancelOrder(db, { orderId: refunded.id, reason: "Customer asked" }, { kind: "staff", staff: cafe.cashier });
    const unpaid = await cafe.guestTableOrder();
    const paidCash = await cafe.guestTableOrder();
    await markCashPaid(db, paidCash.id, cafe.cashier);
    for (const o of [refunded, unpaid, paidCash]) await at(o.id, "2026-12-05T02:00:00Z");
    expect((await salesByDay(db, RANGE))[1]).toEqual({ day: "2026-12-05", orders: 1, salesCents: ENSAYMADA_CENTS, deliveryFeeCents: 0 });
  });

  it("leaves out orders outside the range", async () => {
    const old = await cafe.customerTableOrder();
    await at(old.id, "2026-12-03T15:59:00Z"); // 11:59 PM on 3 Dec in Manila
    expect((await salesByDay(db, RANGE)).every((d) => d.orders === 0)).toBe(true);
  });

  it("ranks top products by quantity, with revenue", async () => {
    const a = await cafe.customerTableOrder();
    const b = await cafe.customerDeliveryOrder();
    await db.update(orders).set({ createdAt: new Date("2026-12-05T02:00:00Z") }).where(inArray(orders.id, [a.id, b.id]));
    expect(await topProducts(db, RANGE)).toEqual([{ productId: cafe.ensaymada.id, name: "Ube Ensaymada", quantity: 2, revenueCents: ENSAYMADA_CENTS * 2 }]);
  });

  it("shows zero, not minus zero, for an item that was only restocked", async () => {
    await db.update(stockMovements).set({ createdAt: new Date("2026-12-05T02:00:00Z") }); // the opening stock
    const [row] = await stockUsage(db, RANGE);
    expect(Object.is(row.used, 0) && Object.is(row.wasted, 0)).toBe(true);
  });

  it("stock usage nets a cancel restore and separates waste and restock", async () => {
    const kept = await cafe.customerTableOrder(); // uses 1
    const cancelled = await cafe.customerTableOrder(); // uses 1, then restored while still placed
    await cancelOrder(db, { orderId: cancelled.id, reason: "Customer asked" }, { kind: "staff", staff: cafe.cashier });
    await advanceOrderStatus(db, { orderId: kept.id, from: "placed" }, cafe.barista);
    await recordMovement(db, cafe.itemId, movementInputSchema.parse({ kind: "waste", amount: "2", note: "" }), cafe.manager.id);
    await recordMovement(db, cafe.itemId, movementInputSchema.parse({ kind: "restock", amount: "5", note: "" }), cafe.manager.id);
    await db.update(stockMovements).set({ createdAt: new Date("2026-12-05T02:00:00Z") });
    // Restocked 25 = the item's opening stock of 20 (recorded as a restock) + the restock of 5.
    expect(await stockUsage(db, RANGE)).toEqual([{ itemId: cafe.itemId, name: "Ube ensaymada", unit: "pc", used: 1, wasted: 2, restocked: 25 }]);
  });
});
