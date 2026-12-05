import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { staffShifts, users } from "@/lib/db/schema";
import { addShift, deleteShift, listNextShifts, listShiftsBetween, SHIFT_MESSAGES } from "@/lib/services/shifts";
import { parseWeek, shiftLabel, weekDays, weekStart } from "@/lib/shifts/week";
import { canSchedule } from "@/lib/staff/rules";
import { shiftInputSchema } from "@/lib/validation/shifts";
import { setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

const TZ = "Asia/Manila";
const manila = (iso: string) => new Date(`${iso}+08:00`);
/** "Now" for the service tests: the morning before the shifts they add. */
const NOW = manila("2026-12-05T08:00:00");
const person = (role: Parameters<typeof canSchedule>[0]["role"], id = crypto.randomUUID()) => ({ id, role });

describe("canSchedule", () => {
  it("follows the staff limits, and lets people schedule themselves", () => {
    const manager = person("manager");
    expect(canSchedule(manager, manager)).toBe(true);
    expect(canSchedule(manager, person("manager"))).toBe(false);
    expect(canSchedule(manager, person("owner"))).toBe(false);
    expect(canSchedule(manager, person("rider"))).toBe(true);
    expect(canSchedule(person("owner"), person("manager"))).toBe(true);
    expect(canSchedule(person("owner"), person("customer"))).toBe(false);
  });
});

describe("week helpers", () => {
  it("finds the Monday of a week", () => {
    expect(weekStart({ year: 2026, month: 12, day: 6 })).toEqual({ year: 2026, month: 11, day: 30 }); // Sunday
    expect(weekStart({ year: 2026, month: 12, day: 7 })).toEqual({ year: 2026, month: 12, day: 7 }); // Monday
    expect(weekDays({ year: 2026, month: 12, day: 28 }).map((d) => d.day)).toEqual([28, 29, 30, 31, 1, 2, 3]);
  });
  it("reads the week parameter, falling back to this week", () => {
    const today = { year: 2026, month: 12, day: 5 };
    expect(parseWeek("2026-12-10", today)).toEqual({ year: 2026, month: 12, day: 7 });
    expect(parseWeek("junk", today)).toEqual({ year: 2026, month: 11, day: 30 });
    expect(parseWeek(undefined, today)).toEqual({ year: 2026, month: 11, day: 30 });
  });
  it("labels a shift in store time", () => {
    expect(shiftLabel(manila("2026-12-06T07:00:00"), manila("2026-12-06T15:00:00"), TZ)).toBe("Sun 6 Dec · 7:00 AM – 3:00 PM");
  });
});

describe("shiftInputSchema", () => {
  const base = { userId: crypto.randomUUID(), date: "2026-12-06", start: "07:00", end: "15:00", note: "" };
  it("builds store-time instants", () => {
    const parsed = shiftInputSchema.parse(base);
    expect(parsed.startsAt.toISOString()).toBe("2026-12-05T23:00:00.000Z");
    expect(parsed.endsAt.toISOString()).toBe("2026-12-06T07:00:00.000Z");
    expect(parsed.note).toBeNull();
  });
  it("wants the end after the start, on the quarter hour, and at most 16 hours", () => {
    expect(shiftInputSchema.safeParse({ ...base, end: "07:00" }).error?.issues[0].message).toBe("The shift has to end after it starts.");
    expect(shiftInputSchema.safeParse({ ...base, start: "07:10" }).error?.issues[0].message).toBe("Use times on the quarter hour.");
    expect(shiftInputSchema.safeParse({ ...base, start: "06:00", end: "22:15" }).error?.issues[0].message).toBe("A shift can be at most 16 hours.");
  });
});

describe("shift service", () => {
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

  const input = (userId: string, start: string, end: string, note: string | null = null) => ({
    userId,
    startsAt: manila(`2026-12-06T${start}:00`),
    endsAt: manila(`2026-12-06T${end}:00`),
    note,
  });

  it("adds a shift", async () => {
    const result = await addShift(db, input(cafe.rider.id, "07:00", "15:00", "Opening"), cafe.manager, NOW);
    expect(result).toMatchObject({ ok: true, shift: { userId: cafe.rider.id, fullName: "Rex Rider", role: "rider", note: "Opening" } });
    const [row] = await db.select().from(staffShifts);
    expect(row.createdBy).toBe(cafe.manager.id);
  });

  it("refuses an overlap by one minute but allows touching shifts", async () => {
    await addShift(db, input(cafe.rider.id, "07:00", "15:00"), cafe.manager, NOW);
    expect(await addShift(db, input(cafe.rider.id, "14:45", "18:00"), cafe.manager, NOW)).toEqual({
      ok: false,
      message: "Rex already has a shift then (Sun 6 Dec · 7:00 AM – 3:00 PM).",
    });
    expect((await addShift(db, input(cafe.rider.id, "15:00", "18:00"), cafe.manager, NOW)).ok).toBe(true);
    expect((await addShift(db, input(cafe.rider2.id, "07:00", "15:00"), cafe.manager, NOW)).ok).toBe(true);
  });

  it("doesn't let a manager schedule a manager or the owner", async () => {
    const other = await db.update(users).set({ role: "manager" }).where(eq(users.id, cafe.cashier2.id)).returning();
    expect(await addShift(db, input(cafe.owner.id, "07:00", "15:00"), cafe.manager, NOW)).toEqual({ ok: false, message: SHIFT_MESSAGES.notAllowed });
    expect(await addShift(db, input(other[0].id, "07:00", "15:00"), cafe.manager, NOW)).toEqual({ ok: false, message: SHIFT_MESSAGES.notAllowed });
    expect((await addShift(db, input(cafe.manager.id, "07:00", "15:00"), cafe.manager, NOW)).ok).toBe(true);
    expect(await addShift(db, input(cafe.cara.id, "07:00", "15:00"), cafe.owner, NOW)).toEqual({ ok: false, message: SHIFT_MESSAGES.notAllowed });
  });

  it("refuses a shift that has already started", async () => {
    const at = manila("2026-12-06T07:00:00");
    expect(await addShift(db, input(cafe.rider.id, "07:00", "15:00"), cafe.manager, at)).toEqual({ ok: false, message: SHIFT_MESSAGES.past });
    expect(await addShift(db, input(cafe.rider.id, "07:00", "15:00"), cafe.manager, manila("2026-12-06T06:59:00"))).toMatchObject({ ok: true });
  });

  it("refuses a deactivated person", async () => {
    await db.update(users).set({ isActive: false }).where(eq(users.id, cafe.rider.id));
    expect(await addShift(db, input(cafe.rider.id, "07:00", "15:00"), cafe.manager, NOW)).toEqual({ ok: false, message: SHIFT_MESSAGES.inactive });
  });

  it("deletes an upcoming shift but not one that started", async () => {
    const added = await addShift(db, input(cafe.rider.id, "07:00", "15:00"), cafe.manager, NOW);
    const id = added.ok ? added.shift.id : "";
    expect(await deleteShift(db, id, cafe.manager, manila("2026-12-06T07:00:00"))).toEqual({ ok: false, message: SHIFT_MESSAGES.started });
    expect(await deleteShift(db, id, cafe.owner, manila("2026-12-06T06:59:00"))).toEqual({ ok: true });
    expect(await db.select().from(staffShifts)).toEqual([]);
    expect(await deleteShift(db, id, cafe.owner, manila("2026-12-06T06:00:00"))).toEqual({ ok: false, message: SHIFT_MESSAGES.missing });
  });

  it("doesn't let a manager delete the owner's shift", async () => {
    const added = await addShift(db, input(cafe.owner.id, "07:00", "15:00"), cafe.owner, NOW);
    expect(await deleteShift(db, added.ok ? added.shift.id : "", cafe.manager, manila("2026-12-05T08:00:00"))).toEqual({
      ok: false,
      message: SHIFT_MESSAGES.notAllowed,
    });
  });

  it("lists a week and the next shifts in order", async () => {
    await addShift(db, input(cafe.rider.id, "15:00", "20:00"), cafe.manager, NOW);
    await addShift(db, input(cafe.barista.id, "07:00", "12:00"), cafe.manager, NOW);
    await addShift(db, input(cafe.rider.id, "07:00", "11:00"), cafe.manager, NOW);
    const week = await listShiftsBetween(db, manila("2026-12-01T00:00:00"), manila("2026-12-08T00:00:00"));
    expect(week.map((s) => [s.fullName, s.startsAt.toISOString()])).toEqual([
      ["Bea Barista", "2026-12-05T23:00:00.000Z"],
      ["Rex Rider", "2026-12-05T23:00:00.000Z"],
      ["Rex Rider", "2026-12-06T07:00:00.000Z"],
    ]);
    // At 8:00 the 7:00–11:00 shift is under way: it still shows, ahead of the later one.
    const next = await listNextShifts(db, cafe.rider.id, manila("2026-12-06T08:00:00"));
    expect(next.map((s) => s.startsAt.toISOString())).toEqual(["2026-12-05T23:00:00.000Z", "2026-12-06T07:00:00.000Z"]);
    expect(await listNextShifts(db, cafe.rider.id, manila("2026-12-06T20:00:00"))).toEqual([]);
  });
});
