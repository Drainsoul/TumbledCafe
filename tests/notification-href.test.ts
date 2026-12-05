import { describe, expect, it } from "vitest";
import { notificationHref } from "@/lib/notifications/href";

describe("notificationHref", () => {
  it("opens the order for order notifications", () => {
    expect(notificationHref({ kind: "status", orderCode: "TC-AB12" })).toBe("/orders/TC-AB12");
  });
  it("opens the wallet for top-ups", () => {
    expect(notificationHref({ kind: "wallet", orderCode: null })).toBe("/wallet");
  });
  it("goes nowhere without an order", () => {
    expect(notificationHref({ kind: "paid", orderCode: null })).toBeNull();
  });
});
