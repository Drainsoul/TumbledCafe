import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { assignLanes, type KitchenOrder } from "@/lib/orders/lanes";
import { claimDelivery } from "@/lib/services/delivery";
import { advanceOrderStatus, cancelOrder } from "@/lib/services/operations";
import { createPayCode } from "@/lib/services/pay-codes";
import { placePosOrder } from "@/lib/services/pos";
import { listKitchenOrders } from "@/lib/services/queue";
import { posInputSchema } from "@/lib/validation/pos";
import { ENSAYMADA_CENTS, NINE_AM, manila, setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

const KEYS = [
  "code",
  "createdAt",
  "displayName",
  "dueAt",
  "fulfillment",
  "id",
  "items",
  "notes",
  "paymentMethod",
  "paymentStatus",
  "pickupSlotAt",
  "riderName",
  "status",
  "tableNumber",
  "totalCents",
];

const card = (over: Partial<KitchenOrder>): KitchenOrder => ({
  id: crypto.randomUUID(),
  code: "TC-AAAA",
  status: "placed",
  fulfillment: "counter",
  tableNumber: null,
  pickupSlotAt: null,
  dueAt: null,
  displayName: "Jo",
  createdAt: "2026-12-03T00:50:00.000Z",
  notes: null,
  paymentMethod: "cash",
  paymentStatus: "paid",
  totalCents: 100,
  items: [],
  riderName: null,
  ...over,
});

describe("assignLanes", () => {
  it("holds a scheduled pickup in Later until its prep time comes", () => {
    const pickup = card({ code: "TC-PICK", fulfillment: "scheduled_pickup", pickupSlotAt: "2026-12-03T02:30:00.000Z", dueAt: "2026-12-03T02:00:00.000Z" });
    expect(assignLanes([pickup], new Date("2026-12-03T01:59:00Z")).later.map((o) => o.code)).toEqual(["TC-PICK"]);
    const due = assignLanes([pickup], new Date("2026-12-03T02:00:00Z"));
    expect([due.later.length, due.new.map((o) => o.code)]).toEqual([0, ["TC-PICK"]]);
  });

  it("sorts each lane oldest first and Later by slot", () => {
    const lanes = assignLanes(
      [
        card({ code: "TC-NEW2", createdAt: "2026-12-03T00:55:00.000Z" }),
        card({ code: "TC-NEW1", createdAt: "2026-12-03T00:40:00.000Z" }),
        card({ code: "TC-PREP", status: "preparing" }),
        card({ code: "TC-REDY", status: "ready" }),
        card({ code: "TC-LAT2", fulfillment: "scheduled_pickup", pickupSlotAt: "2026-12-03T05:00:00.000Z", dueAt: "2026-12-03T04:30:00.000Z" }),
        card({ code: "TC-LAT1", fulfillment: "scheduled_pickup", pickupSlotAt: "2026-12-03T04:00:00.000Z", dueAt: "2026-12-03T03:30:00.000Z", createdAt: "2026-12-03T00:59:00.000Z" }),
      ],
      new Date("2026-12-03T01:00:00Z"),
    );
    expect(Object.fromEntries(Object.entries(lanes).map(([k, v]) => [k, v.map((o) => o.code)]))).toEqual({
      later: ["TC-LAT1", "TC-LAT2"],
      new: ["TC-NEW1", "TC-NEW2"],
      preparing: ["TC-PREP"],
      ready: ["TC-REDY"],
    });
  });
});

describe("listKitchenOrders", () => {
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

  it("lists active orders only, with call-out names and no personal details", async () => {
    const table = await cafe.customerTableOrder();
    const delivery = await cafe.customerDeliveryOrder();
    const pickup = await cafe.customerPickupOrder(manila("2026-12-03T11:00:00"));
    const served = await cafe.guestTableOrder();
    const cancelled = await cafe.guestTableOrder();
    await cancelOrder(db, { orderId: cancelled.id, reason: "Duplicate order" }, { kind: "staff", staff: cafe.cashier });
    await advanceOrderStatus(db, { orderId: served.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: served.id, from: "preparing" }, cafe.barista);

    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    const pos = await placePosOrder(
      db,
      posInputSchema.parse({ lines: cafe.line(2), fulfillment: "counter", name: "Jo", payment: "wallet", payCode: code, expectedTotalCents: 2 * ENSAYMADA_CENTS, clientRequestId: crypto.randomUUID() }),
      cafe.cashier,
      NINE_AM,
    );
    if (!pos.ok) throw new Error("POS order failed");

    const list = await listKitchenOrders(db, { prepLeadMinutes: 30 });
    const byCode = new Map(list.map((o) => [o.code, o]));
    expect([...byCode.keys()].sort()).toEqual([table.code, delivery.code, pickup.code, served.code, pos.order.code].sort());
    expect(byCode.get(table.code)).toMatchObject({ displayName: "Cara", tableNumber: 2, fulfillment: "table", status: "placed", items: [{ name: "Ube Ensaymada", optionSummary: "", quantity: 1 }] });
    expect(byCode.get(pos.order.code)).toMatchObject({ displayName: "Jo", items: [{ quantity: 2 }] });
    expect(byCode.get(served.code)).toMatchObject({ displayName: "Ana", status: "ready", paymentStatus: "unpaid" });
    expect(byCode.get(pickup.code)).toMatchObject({
      pickupSlotAt: manila("2026-12-03T11:00:00").toISOString(),
      dueAt: manila("2026-12-03T10:30:00").toISOString(),
    });
    for (const order of list) expect(Object.keys(order).sort()).toEqual(KEYS);
  });
});

describe("listKitchenOrders and riders", () => {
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

  it("shows who claimed a ready delivery", async () => {
    const order = await cafe.readyDeliveryOrder();
    const settings = { prepLeadMinutes: 30 };
    expect((await listKitchenOrders(db, settings)).find((o) => o.id === order.id)?.riderName).toBeNull();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    expect((await listKitchenOrders(db, settings)).find((o) => o.id === order.id)?.riderName).toBe("Rex");
  });
});
