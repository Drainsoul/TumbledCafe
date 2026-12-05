import { describe, expect, it } from "vitest";
import { CASH_ROLES, KITCHEN_ROLES, RIDER_ROLES, hasRole } from "@/lib/auth/roles";
import { FINAL_STATUSES, STATUS_LABELS, addressFirstLine, firstName, isHandOver, nextStatus, notificationFor } from "@/lib/orders/status";

describe("nextStatus", () => {
  it("moves every in-store and pickup order through the kitchen to handover", () => {
    for (const f of ["counter", "scheduled_pickup", "table", "delivery"] as const) {
      expect(nextStatus(f, "placed")).toBe("preparing");
      expect(nextStatus(f, "preparing")).toBe("ready");
    }
    expect(nextStatus("counter", "ready")).toBe("picked_up");
    expect(nextStatus("scheduled_pickup", "ready")).toBe("picked_up");
    expect(nextStatus("table", "ready")).toBe("served");
  });

  it("leaves delivery after ready to riders, and never moves finished or cancelled orders", () => {
    expect(nextStatus("delivery", "ready")).toBeNull();
    expect(nextStatus("table", "cancelled")).toBeNull();
    expect(nextStatus("table", "served")).toBeNull();
    expect(nextStatus("counter", "picked_up")).toBeNull();
    expect(nextStatus("delivery", "out_for_delivery")).toBeNull();
  });

  it("knows which step is a handover", () => {
    expect(isHandOver("ready")).toBe(true);
    expect(isHandOver("placed")).toBe(false);
  });

  it("labels statuses and splits kitchen and cash roles", () => {
    expect(STATUS_LABELS.preparing).toBe("Preparing");
    expect(STATUS_LABELS.out_for_delivery).toBe("On the way");
    expect(KITCHEN_ROLES).toEqual(["barista", "cashier", "manager", "owner"]);
    expect(CASH_ROLES).toEqual(["cashier", "manager", "owner"]);
  });
});

describe("notificationFor", () => {
  const status = (to: Parameters<typeof nextStatus>[1], fulfillment: Parameters<typeof nextStatus>[0] = "counter", tableNumber: number | null = null) =>
    notificationFor({ kind: "status", to, code: "TC-AB12", fulfillment, tableNumber });

  it("tells the customer when the kitchen starts", () => {
    expect(status("preparing")).toEqual({ kind: "status", title: "We're making your order", body: "TC-AB12 is being prepared." });
  });

  it("says where to collect a ready order", () => {
    expect(status("ready")).toEqual({ kind: "status", title: "Your order is ready", body: "Pick up TC-AB12 at the counter." });
    expect(status("ready", "scheduled_pickup")?.body).toBe("Pick up TC-AB12 at the counter.");
    expect(status("ready", "table", 5)?.body).toBe("We're bringing TC-AB12 to Table 5.");
    expect(status("ready", "delivery")?.body).toBe("TC-AB12 is waiting for a rider.");
  });

  it("closes the order off", () => {
    expect(status("served", "table", 5)).toEqual({ kind: "status", title: "Enjoy!", body: "TC-AB12 is complete." });
    expect(status("picked_up")?.title).toBe("Enjoy!");
  });

  it("explains a staff cancel and the refund", () => {
    expect(notificationFor({ kind: "cancelled", code: "TC-AB12", reason: "Out of an ingredient", refundCents: 14400 })).toEqual({
      kind: "cancelled",
      title: "Order cancelled",
      body: "TC-AB12 was cancelled: Out of an ingredient. ₱144.00 is back in your wallet.",
    });
    expect(notificationFor({ kind: "cancelled", code: "TC-AB12", reason: "Customer asked", refundCents: null })?.body).toBe(
      "TC-AB12 was cancelled: Customer asked.",
    );
  });

  it("sends a receipt for a counter wallet charge", () => {
    expect(notificationFor({ kind: "paid", code: "TC-AB12", amountCents: 9500 })).toEqual({
      kind: "paid",
      title: "Paid at the counter",
      body: "₱95.00 from your wallet for TC-AB12.",
    });
  });

  it("stays quiet for steps the customer owns", () => {
    expect(status("placed")).toBeNull();
    expect(status("cancelled")).toBeNull();
  });
});

describe("delivery rules", () => {
  it("leaves ready deliveries to riders", () => {
    expect(nextStatus("delivery", "ready")).toBeNull();
  });

  it("doesn't count an on-the-way order as final", () => {
    expect(FINAL_STATUSES).not.toContain("out_for_delivery");
    expect(FINAL_STATUSES).toContain("delivered");
  });

  it("lets riders and management do the rider job, nobody else", () => {
    expect(hasRole("rider", RIDER_ROLES)).toBe(true);
    expect(hasRole("manager", RIDER_ROLES)).toBe(true);
    expect(hasRole("owner", RIDER_ROLES)).toBe(true);
    expect(hasRole("barista", RIDER_ROLES)).toBe(false);
    expect(hasRole("cashier", RIDER_ROLES)).toBe(false);
    expect(hasRole("customer", RIDER_ROLES)).toBe(false);
  });

  it("shows only the first line of an address", () => {
    expect(addressFirstLine("12 Mabini St, Makati")).toBe("12 Mabini St");
    expect(addressFirstLine("Unit 4\nTower B")).toBe("Unit 4");
    expect(addressFirstLine("  Blk 7 Lot 3  ")).toBe("Blk 7 Lot 3");
    const long = "A".repeat(60);
    expect(addressFirstLine(long)).toBe(`${"A".repeat(39)}…`);
    expect(addressFirstLine(long)).toHaveLength(40);
  });

  it("takes a first name", () => {
    expect(firstName("Rex Rider")).toBe("Rex");
    expect(firstName("  ")).toBeNull();
    expect(firstName(null)).toBeNull();
  });

  it("tells the customer their order is on the way, with the rider's name", () => {
    const base = { kind: "status", code: "TC-AB12", fulfillment: "delivery", tableNumber: null } as const;
    expect(notificationFor({ ...base, to: "out_for_delivery", riderName: "Rex" })).toEqual({
      kind: "status",
      title: "On the way",
      body: "Rex is bringing TC-AB12 to you.",
    });
    expect(notificationFor({ ...base, to: "out_for_delivery", riderName: null })?.body).toBe("Your rider is bringing TC-AB12 to you.");
    expect(notificationFor({ ...base, to: "delivered" })).toEqual({ kind: "status", title: "Delivered", body: "TC-AB12 was delivered. Enjoy!" });
  });
});
