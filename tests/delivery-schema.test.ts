import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { orders, type Order } from "@/lib/db/schema";
import { createUser } from "@/lib/services/users";
import { createTestDb, violatedConstraint } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let customerId: string;
let riderId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  customerId = (await createUser(db, { email: "c@t.test", password: "brew12345", fullName: "Cara" })).id;
  riderId = (await createUser(db, { email: "r@t.test", password: "brew12345", fullName: "Rex", role: "rider" })).id;
});
afterEach(async () => {
  await close();
});

async function order(fulfillment: Order["fulfillment"]): Promise<Order> {
  const [row] = await db
    .insert(orders)
    .values({
      code: `TC-${fulfillment === "delivery" ? "DDDD" : "TTTT"}`,
      customerId,
      channel: "online",
      fulfillment,
      deliveryAddress: fulfillment === "delivery" ? "12 Mabini St" : null,
      subtotalCents: 1000,
      totalCents: 1000,
      paymentMethod: "wallet",
      paymentStatus: "paid",
      status: "ready",
      clientRequestId: crypto.randomUUID(),
    })
    .returning();
  return row;
}

describe("delivery columns", () => {
  it("stores claimed_at on an order", async () => {
    const delivery = await order("delivery");
    const at = new Date("2026-12-05T06:00:00Z");
    await db.update(orders).set({ riderId, claimedAt: at }).where(eq(orders.id, delivery.id));
    const [row] = await db.select().from(orders).where(eq(orders.id, delivery.id));
    expect(row.riderId).toBe(riderId);
    expect(row.claimedAt).toEqual(at);
  });

  it("refuses a rider on a non-delivery order", async () => {
    const pickup = await order("scheduled_pickup");
    expect(await violatedConstraint(db.update(orders).set({ riderId }).where(eq(orders.id, pickup.id)))).toBe("orders_rider_only_delivery");
  });
});
