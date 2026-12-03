import { describe, expect, it } from "vitest";
import type { DayHours } from "@/lib/db/schema";
import { hoursLabel, isOfferedSlot, isOpenNow, pickupLabel, pickupSlots, usualHoursLabel, zonedDateTime, zonedParts, type SlotSettings } from "@/lib/slots";

const allWeek = (): DayHours[] => Array.from({ length: 7 }, () => ({ open: "07:00", close: "21:00" }));

const settings = (overrides: Partial<SlotSettings> = {}): SlotSettings => ({
  timezone: "Asia/Manila",
  hours: allWeek(),
  slotMinutes: 15,
  prepLeadMinutes: 30,
  daysAhead: 2,
  maxOrdersPerSlot: 10,
  isAcceptingOrders: true,
  ...overrides,
});

// 2026-12-03 is a Thursday. Manila is UTC+8.
const at = (iso: string) => new Date(iso);
const none = new Map<number, number>();
const manila = (iso: string) => new Date(`${iso}+08:00`);

describe("Manila time helpers", () => {
  it("reads the wall clock in the store's zone, whatever the server zone", () => {
    expect(zonedParts(at("2026-12-03T16:30:00Z"), "Asia/Manila")).toEqual({ year: 2026, month: 12, day: 4, weekday: 5, minutes: 30 });
  });

  it("turns a Manila wall time back into the right instant", () => {
    expect(zonedDateTime({ year: 2026, month: 12, day: 4 }, 7 * 60, "Asia/Manila").toISOString()).toBe("2026-12-03T23:00:00.000Z");
  });
});

describe("pickup slots", () => {
  it("starts 30 minutes out, ends a slot before closing, and offers tomorrow", () => {
    const now = at("2026-12-03T01:00:00Z"); // 09:00 Thu in Manila
    expect(isOpenNow(settings(), now)).toBe(true);
    const slots = pickupSlots(settings(), now, none);
    const today = slots.filter((s) => s.dayLabel === "Today");
    const tomorrow = slots.filter((s) => s.dayLabel === "Tomorrow");
    expect(today[0]).toMatchObject({ label: "9:30 AM", remaining: 10 });
    expect(today[0].at.getTime()).toBe(manila("2026-12-03T09:30:00").getTime());
    expect(today.at(-1)?.label).toBe("8:45 PM");
    expect(tomorrow[0].at.getTime()).toBe(manila("2026-12-04T07:00:00").getTime());
    expect(tomorrow[0].label).toBe("7:00 AM");
    expect(tomorrow.at(-1)?.label).toBe("8:45 PM");
  });

  it("offers only tomorrow when today's last slot is inside the prep lead", () => {
    const now = at("2026-12-03T12:50:00Z"); // 20:50 Thu
    expect(isOpenNow(settings(), now)).toBe(true);
    const slots = pickupSlots(settings(), now, none);
    expect(slots.some((s) => s.dayLabel === "Today")).toBe(false);
    expect(slots[0].at.getTime()).toBe(manila("2026-12-04T07:00:00").getTime());
  });

  it("treats just after midnight as the new day", () => {
    const now = at("2026-12-03T16:30:00Z"); // 00:30 Fri 4 Dec
    expect(isOpenNow(settings(), now)).toBe(false);
    const slots = pickupSlots(settings(), now, none);
    expect(slots[0]).toMatchObject({ dayLabel: "Today", label: "7:00 AM" });
    expect(slots[0].at.getTime()).toBe(manila("2026-12-04T07:00:00").getTime());
    expect(hoursLabel(settings(), now)).toBe("Closed now · Opens at 7:00 AM");
  });

  it("skips a weekday that is closed", () => {
    const hours = allWeek();
    hours[4] = null; // Thursday
    const now = at("2026-12-03T01:00:00Z");
    expect(isOpenNow(settings({ hours }), now)).toBe(false);
    expect(pickupSlots(settings({ hours }), now, none).some((s) => s.dayLabel === "Today")).toBe(false);
    expect(hoursLabel(settings({ hours }), now)).toBe("Closed today · Opens tomorrow at 7:00 AM");
  });

  it("hides full slots and counts what's left", () => {
    const now = at("2026-12-03T01:00:00Z");
    const first = manila("2026-12-03T09:30:00").getTime();
    const second = manila("2026-12-03T09:45:00").getTime();
    const slots = pickupSlots(settings(), now, new Map([[first, 10], [second, 9]]));
    expect(slots[0]).toMatchObject({ label: "9:45 AM", remaining: 1 });
  });

  it("offers nothing when the store isn't taking orders", () => {
    const now = at("2026-12-03T01:00:00Z");
    const closed = settings({ isAcceptingOrders: false });
    expect(pickupSlots(closed, now, none)).toEqual([]);
    expect(isOpenNow(closed, now)).toBe(false);
    expect(hoursLabel(closed, now)).toBe("Not taking orders right now");
  });

  it("checks whether a requested time is one we'd offer now", () => {
    const now = at("2026-12-03T01:00:00Z");
    expect(isOfferedSlot(settings(), now, none, manila("2026-12-03T09:15:00"))).toBe(false);
    expect(isOfferedSlot(settings(), now, none, manila("2026-12-03T09:30:00"))).toBe(true);
    expect(isOfferedSlot(settings(), now, none, manila("2026-12-03T09:31:00"))).toBe(false);
  });
});

describe("hours label", () => {
  it("shows today's hours while open", () => {
    expect(hoursLabel(settings(), at("2026-12-03T01:00:00Z"))).toBe("Open today · 7:00 AM – 9:00 PM");
  });

  it("points to tomorrow after closing", () => {
    expect(hoursLabel(settings(), at("2026-12-03T13:30:00Z"))).toBe("Closed now · Opens tomorrow at 7:00 AM");
  });
});

describe("usual hours label", () => {
  it("describes the hours without depending on the time of day", () => {
    expect(usualHoursLabel(settings())).toBe("Hours 7:00 AM – 9:00 PM");
    const hours = allWeek();
    hours[0] = { open: "08:00", close: "18:00" };
    expect(usualHoursLabel(settings({ hours }))).toBe("Open daily · see today's hours");
    expect(usualHoursLabel(settings({ hours: Array.from({ length: 7 }, () => null) }))).toBe("Hours to be announced");
  });
});

describe("pickup label", () => {
  it("says Today or Tomorrow in store time, else the date", () => {
    const now = at("2026-12-03T01:00:00Z"); // 09:00 Thu 3 Dec, Manila
    expect(pickupLabel(manila("2026-12-03T10:15:00"), now, "Asia/Manila")).toBe("10:15 AM, Today");
    expect(pickupLabel(manila("2026-12-04T07:00:00"), now, "Asia/Manila")).toBe("7:00 AM, Tomorrow");
    expect(pickupLabel(manila("2026-12-06T12:30:00"), now, "Asia/Manila")).toBe("12:30 PM, Sun 6 Dec");
  });
});
