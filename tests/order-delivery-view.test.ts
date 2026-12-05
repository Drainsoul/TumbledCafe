import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import type { OrderStatus } from "@/lib/db/schema";
import { deliveryLine } from "@/lib/orders/status";
import { claimDelivery, pickUpDelivery, releaseDelivery } from "@/lib/services/delivery";
import { getOrderForCustomer } from "@/lib/services/orders";
import { setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

describe("a delivery as its customer sees it", () => {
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

  it("names the rider once claimed, and keeps claim history out of the timeline", async () => {
    const order = await cafe.readyDeliveryOrder();
    expect((await getOrderForCustomer(db, order.code, cafe.cara.id))?.riderFirstName).toBeNull();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await releaseDelivery(db, { orderId: order.id }, cafe.rider);
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    const view = await getOrderForCustomer(db, order.code, cafe.cara.id);
    expect(view?.riderFirstName).toBe("Rex");
    expect(view?.events.map((e) => e.status)).toEqual(["placed", "preparing", "ready", "out_for_delivery"]);
  });
});

describe("deliveryLine", () => {
  const at = (iso: string) => new Date(iso);
  const events: { status: OrderStatus; createdAt: Date }[] = [
    { status: "ready", createdAt: at("2026-12-03T06:00:00Z") },
    { status: "out_for_delivery", createdAt: at("2026-12-03T06:14:00Z") },
    { status: "delivered", createdAt: at("2026-12-03T06:31:00Z") },
  ];
  const line = (status: OrderStatus, riderFirstName: string | null) => deliveryLine({ status, riderFirstName, events }, "Asia/Manila");

  it("tells the customer who's picking it up", () => {
    expect(line("ready", "Rex")).toBe("Rex is picking up your order");
    expect(line("ready", null)).toBeNull();
  });

  it("says when it left and when it arrived, in store time", () => {
    expect(line("out_for_delivery", "Rex")).toBe("On the way with Rex · left 2:14 PM");
    expect(line("out_for_delivery", null)).toBe("On the way with your rider · left 2:14 PM");
    expect(line("delivered", "Rex")).toBe("Delivered at 2:31 PM");
  });

  it("says nothing for other steps", () => {
    expect(line("preparing", "Rex")).toBeNull();
    expect(line("cancelled", "Rex")).toBeNull();
  });
});
