import { describe, expect, it } from "vitest";
import type { KitchenOrder } from "@/lib/orders/lanes";
import { applyPending, type Pending } from "@/lib/staff/pending";

const card = (id: string, status: KitchenOrder["status"]): KitchenOrder => ({
  id,
  code: `TC-${id}`,
  status,
  fulfillment: "counter",
  tableNumber: null,
  pickupSlotAt: null,
  dueAt: null,
  displayName: "Jo",
  createdAt: "2026-12-03T00:00:00.000Z",
  notes: null,
  paymentMethod: "cash",
  paymentStatus: "paid",
  totalCents: 100,
  items: [],
  riderName: null,
});

describe("applyPending", () => {
  it("shows a tapped card where it's going until the server confirms", () => {
    const pending: Pending = new Map([["A", { status: "preparing" }]]);
    expect(applyPending([card("A", "placed"), card("B", "placed")], pending).map((o) => [o.id, o.status])).toEqual([
      ["A", "preparing"],
      ["B", "placed"],
    ]);
  });

  it("hides a card that's being handed over or cancelled", () => {
    const pending: Pending = new Map([["A", { removed: true }]]);
    expect(applyPending([card("A", "ready"), card("B", "ready")], pending).map((o) => o.id)).toEqual(["B"]);
  });

  it("returns the data untouched with nothing pending", () => {
    const orders = [card("A", "placed")];
    expect(applyPending(orders, new Map())).toBe(orders);
  });
});
