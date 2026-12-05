import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import type { Cafe } from "./helpers/cafe";

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
const dbRef = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => session.current), signIn: vi.fn(), signOut: vi.fn(), handlers: {} }));
vi.mock("@/lib/db", async (importOriginal) => ({ ...(await importOriginal<object>()), getDb: () => dbRef.current }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<object>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

const { addShiftAction, deleteShiftAction } = await import("@/app/(site)/admin/shifts/actions");
const { staffShifts } = await import("@/lib/db/schema");
const { setupCafe } = await import("./helpers/cafe");
const { createTestDb } = await import("./helpers/db");

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  dbRef.current = db;
  cafe = await setupCafe(db);
});
afterEach(async () => {
  session.current = null;
  await close();
});

const as = (id: string | null) => {
  session.current = id ? { user: { id } } : null;
};
const START = { attempt: 0 };
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
// A date far ahead so "upcoming" holds whenever the tests run.
const shiftForm = (userId: string, start = "07:00", end = "15:00") => form({ userId, date: "2030-06-01", start, end, note: "" });

describe("shift actions", () => {
  it.each([
    ["signed out", () => null, "Please log in first."],
    ["customer", () => cafe.cara.id, "You don't have permission to do that."],
    ["cashier", () => cafe.cashier.id, "You don't have permission to do that."],
    ["barista", () => cafe.barista.id, "You don't have permission to do that."],
    ["rider", () => cafe.rider.id, "You don't have permission to do that."],
  ])("refuse a %s", async (_, who, expected) => {
    as(who());
    expect((await addShiftAction(START, shiftForm(cafe.rider.id))).message).toBe(expected);
    expect(await deleteShiftAction({ shiftId: crypto.randomUUID() })).toEqual({ ok: false, message: expected });
  });

  it.each([
    ["manager", () => cafe.manager.id],
    ["owner", () => cafe.owner.id],
  ])("let a %s add and delete a shift", async (_, who) => {
    as(who());
    const added = await addShiftAction(START, shiftForm(cafe.rider.id));
    expect(added).toMatchObject({ ok: true, attempt: 1 });
    const [row] = await db.select({ id: staffShifts.id }).from(staffShifts);
    expect(await deleteShiftAction({ shiftId: row.id })).toEqual({ ok: true });
  });

  it("refuses a manager scheduling the owner", async () => {
    as(cafe.manager.id);
    expect((await addShiftAction(START, shiftForm(cafe.owner.id))).message).toBe("You can't schedule this person.");
  });

  it("returns field errors", async () => {
    as(cafe.manager.id);
    expect(await addShiftAction(START, shiftForm(cafe.rider.id, "15:00", "07:00"))).toMatchObject({ fieldErrors: { end: "The shift has to end after it starts." } });
  });
});
