import { describe, expect, it } from "vitest";
import { CASH_ROLES, KITCHEN_ROLES } from "@/lib/auth/roles";
import { STATUS_LABELS, isHandOver, nextStatus, notificationFor } from "@/lib/orders/status";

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

  it("stays quiet for steps that riders or the customer own", () => {
    expect(status("placed")).toBeNull();
    expect(status("cancelled")).toBeNull();
    expect(status("out_for_delivery", "delivery")).toBeNull();
  });
});
