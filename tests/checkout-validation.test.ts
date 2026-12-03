import { describe, expect, it } from "vitest";
import { checkoutInputSchema } from "@/lib/validation/checkout";

const line = { productId: crypto.randomUUID(), optionIds: [], quantity: 1 };
const base = { lines: [line], fulfillment: "scheduled_pickup", pickupSlotAt: "2026-12-04T01:30:00.000Z", expectedTotalCents: 100, clientRequestId: crypto.randomUUID() };

const issues = (input: unknown) => {
  const parsed = checkoutInputSchema.safeParse(input);
  return parsed.success ? [] : parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
};

describe("checkoutInputSchema", () => {
  it("accepts a pickup order and trims empty extras away", () => {
    const parsed = checkoutInputSchema.parse({ ...base, notes: "   ", guestName: "" });
    expect(parsed.notes).toBeUndefined();
    expect(parsed.guestName).toBeUndefined();
  });

  it("asks for an address and phone on delivery", () => {
    expect(issues({ ...base, fulfillment: "delivery", pickupSlotAt: undefined })).toEqual(
      expect.arrayContaining([
        { path: "deliveryAddress", message: "Enter your delivery address." },
        { path: "contactPhone", message: "Enter a phone number we can reach you on." },
      ]),
    );
  });

  it("asks for a pickup time on pickup", () => {
    expect(issues({ ...base, pickupSlotAt: undefined })).toEqual([{ path: "pickupSlotAt", message: "Choose a pickup time." }]);
  });

  it("limits notes to 200 characters and the address to 10–200", () => {
    expect(issues({ ...base, notes: "x".repeat(201) }).map((i) => i.path)).toEqual(["notes"]);
    expect(issues({ ...base, fulfillment: "delivery", deliveryAddress: "short", contactPhone: "0917 123 4567" }).map((i) => i.path)).toEqual(["deliveryAddress"]);
  });

  it("checks the phone format loosely", () => {
    const delivery = { ...base, fulfillment: "delivery", deliveryAddress: "12 Mabini St, Makati" };
    expect(issues({ ...delivery, contactPhone: "+63 917-123-4567" })).toEqual([]);
    expect(issues({ ...delivery, contactPhone: "call me" }).map((i) => i.path)).toEqual(["contactPhone"]);
  });

  it("refuses an empty bag, more than 30 lines and quantities over 20", () => {
    expect(issues({ ...base, lines: [] })).toEqual([{ path: "lines", message: "Your bag is empty." }]);
    expect(issues({ ...base, lines: Array.from({ length: 31 }, () => ({ ...line, productId: crypto.randomUUID() })) }).map((i) => i.path)).toEqual(["lines"]);
    expect(issues({ ...base, lines: [{ ...line, quantity: 21 }] }).map((i) => i.path)).toEqual(["lines.0.quantity"]);
  });

  it("needs a guest name of 2 to 40 characters when one is given", () => {
    expect(issues({ ...base, guestName: "A" }).map((i) => i.path)).toEqual(["guestName"]);
  });
});
