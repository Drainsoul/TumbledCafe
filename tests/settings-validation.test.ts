import { describe, expect, it } from "vitest";
import { readSettingsForm, storeSettingsSchema } from "@/lib/validation/settings";

const OPEN = { closed: false, open: "07:00", close: "21:00" };
const week = (over: Record<number, unknown> = {}) => Array.from({ length: 7 }, (_, d) => over[d] ?? OPEN);
const base = (over: Record<string, unknown> = {}) => ({
  hours: week(),
  slotMinutes: "15",
  prepLeadMinutes: "30",
  daysAhead: "2",
  maxOrdersPerSlot: "10",
  deliveryFee: "49",
  isAcceptingOrders: true,
  ...over,
});
const errorAt = (input: unknown) => {
  const result = storeSettingsSchema.safeParse(input);
  return result.success ? null : result.error.issues.map((i) => [i.path.join("."), i.message]);
};

describe("storeSettingsSchema", () => {
  it("turns a valid week into stored hours, with closed days as null", () => {
    const result = storeSettingsSchema.parse(base({ hours: week({ 0: { closed: true, open: "", close: "" } }) }));
    expect(result.hours[0]).toBeNull();
    expect(result.hours[1]).toEqual({ open: "07:00", close: "21:00" });
    expect(result).toMatchObject({ slotMinutes: 15, prepLeadMinutes: 30, daysAhead: 2, maxOrdersPerSlot: 10, deliveryFeeCents: 4900, isAcceptingOrders: true });
  });

  it("wants closing after opening", () => {
    expect(errorAt(base({ hours: week({ 1: { closed: false, open: "10:00", close: "10:00" } }) }))).toEqual([
      ["hours.1", "Closing time must be after opening time."],
    ]);
  });

  it("wants times on the quarter hour", () => {
    expect(errorAt(base({ hours: week({ 2: { closed: false, open: "09:10", close: "17:00" } }) }))).toEqual([["hours.2", "Use times on the quarter hour."]]);
  });

  it("limits the slot length to the list", () => {
    expect(errorAt(base({ slotMinutes: "25" }))).toEqual([["slotMinutes", "Choose 10, 15, 20, 30 or 60 minutes."]]);
  });

  it("checks the number ranges", () => {
    expect(errorAt(base({ prepLeadMinutes: "241" }))).toEqual([["prepLeadMinutes", "Between 0 and 240 minutes."]]);
    expect(errorAt(base({ daysAhead: "0" }))).toEqual([["daysAhead", "Between 1 and 7 days."]]);
    expect(errorAt(base({ maxOrdersPerSlot: "101" }))).toEqual([["maxOrdersPerSlot", "Between 1 and 100 orders."]]);
  });

  it("takes the delivery fee in pesos, up to ₱1,000", () => {
    expect(errorAt(base({ deliveryFee: "1000.01" }))).toEqual([["deliveryFee", "Up to ₱1,000."]]);
    expect(storeSettingsSchema.parse(base({ deliveryFee: "0" })).deliveryFeeCents).toBe(0);
    expect(storeSettingsSchema.parse(base({ deliveryFee: "1,000" })).deliveryFeeCents).toBe(100_000);
  });

  it("allows every day closed", () => {
    const closed = { closed: true, open: "", close: "" };
    expect(storeSettingsSchema.parse(base({ hours: week(Object.fromEntries(Array.from({ length: 7 }, (_, d) => [d, closed]))) })).hours).toEqual(
      Array(7).fill(null),
    );
  });
});

describe("readSettingsForm", () => {
  it("reads the form the settings page posts", () => {
    const form = new FormData();
    for (let d = 0; d < 7; d++) {
      if (d === 0) form.set(`hours.${d}.closed`, "on");
      form.set(`hours.${d}.open`, "08:00");
      form.set(`hours.${d}.close`, "20:00");
    }
    form.set("slotMinutes", "20");
    form.set("prepLeadMinutes", "15");
    form.set("daysAhead", "3");
    form.set("maxOrdersPerSlot", "8");
    form.set("deliveryFee", "60");
    const parsed = storeSettingsSchema.parse(readSettingsForm(form));
    expect(parsed.hours[0]).toBeNull();
    expect(parsed.hours[3]).toEqual({ open: "08:00", close: "20:00" });
    expect(parsed).toMatchObject({ slotMinutes: 20, prepLeadMinutes: 15, daysAhead: 3, maxOrdersPerSlot: 8, deliveryFeeCents: 6000, isAcceptingOrders: false });
  });
});
