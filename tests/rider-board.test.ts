import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { advanceOrderStatus } from "@/lib/services/operations";
import { claimDelivery, markDelivered, pickUpDelivery } from "@/lib/services/delivery";
import { listRiderBoard } from "@/lib/services/riders";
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

describe("listRiderBoard", () => {
  it("lists ready unclaimed deliveries without details", async () => {
    const order = await cafe.readyDeliveryOrder();
    const board = await listRiderBoard(db, cafe.rider);
    expect(board.viewer).toEqual({ id: cafe.rider.id, canManage: false });
    expect(board.mine).toEqual([]);
    expect(board.others).toEqual([]);
    expect(board.claimable).toHaveLength(1);
    const card = board.claimable[0];
    expect(card).toMatchObject({
      id: order.id,
      code: order.code,
      status: "ready",
      displayName: "Cara",
      addressLine: "12 Mabini St",
      riderId: null,
      riderName: null,
      leftAt: null,
      detail: null,
      items: [{ name: "Ube Ensaymada", optionSummary: "", quantity: 1 }],
    });
    expect(card.readyAt).toEqual(expect.any(String));
    expect(JSON.stringify(board)).not.toContain("Makati");
    expect(JSON.stringify(board)).not.toContain("0917");
  });

  it("puts the viewer's claims in mine with details, on-the-way first", async () => {
    const first = await cafe.readyDeliveryOrder();
    const second = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: first.id }, cafe.rider);
    await claimDelivery(db, { orderId: second.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: second.id }, cafe.rider);
    const board = await listRiderBoard(db, cafe.rider);
    expect(board.claimable).toEqual([]);
    expect(board.mine.map((c) => [c.code, c.status])).toEqual([
      [second.code, "out_for_delivery"],
      [first.code, "ready"],
    ]);
    expect(board.mine[0]).toMatchObject({ riderId: cafe.rider.id, riderName: "Rex", leftAt: expect.any(String) });
    expect(board.mine[1].detail).toEqual({ address: "12 Mabini St, Makati", contactPhone: "0917 123 4567", notes: null });
  });

  it("never leaks other riders' details", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    const board = await listRiderBoard(db, cafe.rider2);
    expect(board).toMatchObject({ claimable: [], mine: [], others: [] });
    expect(JSON.stringify(board)).not.toContain("Mabini");
  });

  it("shows managers everyone's deliveries, with details", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    const board = await listRiderBoard(db, cafe.manager);
    expect(board.viewer.canManage).toBe(true);
    expect(board.others).toHaveLength(1);
    expect(board.others[0]).toMatchObject({ code: order.code, riderName: "Rex", detail: { address: "12 Mabini St, Makati" } });
  });

  it("leaves out non-delivery, unfinished and delivered orders", async () => {
    const table = await cafe.customerTableOrder();
    await advanceOrderStatus(db, { orderId: table.id, from: "placed" }, cafe.barista);
    await advanceOrderStatus(db, { orderId: table.id, from: "preparing" }, cafe.barista);
    await cafe.customerDeliveryOrder(); // still placed
    const done = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: done.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: done.id }, cafe.rider);
    await markDelivered(db, { orderId: done.id }, cafe.rider);
    const board = await listRiderBoard(db, cafe.manager);
    expect([board.claimable, board.mine, board.others]).toEqual([[], [], []]);
  });
});
