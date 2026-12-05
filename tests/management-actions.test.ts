import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import type { Cafe } from "./helpers/cafe";

/** Management actions: the session decides the role; only the session, cache and Pusher are faked. */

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
vi.mock("@/lib/realtime/server", () => ({ publish: vi.fn(async () => {}), getPusher: () => null }));

const { saveSettingsAction } = await import("@/app/(site)/admin/settings/actions");
const { addTableAction, setTableActiveAction, rotateTableTokenAction } = await import("@/app/(site)/admin/tables/actions");
const { createStaffAction, updateStaffAction, setStaffPasswordAction, setStaffActiveAction } = await import("@/app/(site)/admin/staff/actions");
const { topUpAction } = await import("@/app/(site)/admin/wallets/actions");
const { updateTag } = await import("next/cache");
const { publish } = await import("@/lib/realtime/server");
const { claimDelivery } = await import("@/lib/services/delivery");
const { orders, users } = await import("@/lib/db/schema");
const { setupCafe } = await import("./helpers/cafe");
const { createTestDb } = await import("./helpers/db");

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  dbRef.current = db;
  cafe = await setupCafe(db);
  vi.mocked(updateTag).mockClear();
  vi.mocked(publish).mockClear();
});
afterEach(async () => {
  session.current = null;
  await close();
});

const as = (id: string | null) => {
  session.current = id ? { user: { id } } : null;
};
const DENIED = "You don't have permission to do that.";
const SIGNED_OUT = "Please log in first.";
const START = { attempt: 0 };

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const settingsForm = () => {
  const f = form({ slotMinutes: "15", prepLeadMinutes: "30", daysAhead: "2", maxOrdersPerSlot: "10", deliveryFee: "55", isAcceptingOrders: "on" });
  for (let d = 0; d < 7; d++) {
    f.set(`hours.${d}.open`, "07:00");
    f.set(`hours.${d}.close`, "21:00");
  }
  return f;
};
const staffForm = (over: Record<string, string> = {}) =>
  form({ fullName: "Ria Rider", email: `ria${Math.random().toString(36).slice(2, 7)}@t.test`, role: "rider", password: "pedal12345", confirm: "pedal12345", ...over });
const topUpForm = () => form({ userId: cafe.cara.id, amount: "100", note: "Treat", clientRequestId: crypto.randomUUID() });

/** Run every management action as the current session and collect the messages. */
async function attemptAll(): Promise<(string | undefined)[]> {
  const table = cafe.tables[0];
  return [
    (await saveSettingsAction(START, settingsForm())).message,
    ...[await addTableAction(), await setTableActiveAction({ id: table.id, active: false }), await rotateTableTokenAction({ id: table.id })].map((r) =>
      r.ok ? undefined : r.message,
    ),
    (await createStaffAction(START, staffForm())).message,
    (await updateStaffAction(START, form({ targetId: cafe.barista.id, fullName: "Bea B", role: "barista" }))).message,
    (await setStaffPasswordAction(START, form({ targetId: cafe.barista.id, password: "fresh-beans-9", confirm: "fresh-beans-9" }))).message,
    ((r) => (r.ok ? undefined : r.message))(await setStaffActiveAction({ targetId: cafe.cashier2.id, active: false })),
  ];
}

describe("management actions", () => {
  it.each([
    ["signed out", () => null, SIGNED_OUT],
    ["customer", () => cafe.cara.id, DENIED],
    ["cashier", () => cafe.cashier.id, DENIED],
    ["barista", () => cafe.barista.id, DENIED],
    ["rider", () => cafe.rider.id, DENIED],
  ])("refuse a %s", async (_, who, expected) => {
    as(who());
    expect(await attemptAll()).toEqual(Array(8).fill(expected));
    expect((await topUpAction(START, topUpForm())).message).toBe(expected);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it.each([
    ["manager", () => cafe.manager.id],
    ["owner", () => cafe.owner.id],
  ])("let a %s manage settings, tables and staff", async (_, who) => {
    as(who());
    expect(await attemptAll()).toEqual(Array(8).fill(undefined));
  });

  it("keeps top-ups to the owner", async () => {
    as(cafe.manager.id);
    expect((await topUpAction(START, topUpForm())).message).toBe(DENIED);
    as(cafe.owner.id);
    expect(await topUpAction(START, topUpForm())).toMatchObject({ ok: true, attempt: 1 });
    expect(await cafe.balance(cafe.cara.id)).toBe(1_000_000 + 10_000);
  });

  it("refreshes the cached settings after saving", async () => {
    as(cafe.manager.id);
    expect(await saveSettingsAction(START, settingsForm())).toMatchObject({ ok: true });
    expect(updateTag).toHaveBeenCalledWith("store-settings");
  });

  it("returns field errors for a bad settings form", async () => {
    as(cafe.manager.id);
    const f = settingsForm();
    f.set("hours.1.close", "06:00");
    expect(await saveSettingsAction(START, f)).toMatchObject({ fieldErrors: { "hours.1": "Closing time must be after opening time." } });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("tells riders when a deactivated rider's claim goes back", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    vi.mocked(publish).mockClear();
    as(cafe.manager.id);
    expect(await setStaffActiveAction({ targetId: cafe.rider.id, active: false })).toEqual({ ok: true });
    const calls = vi.mocked(publish).mock.calls.map(([channel, event]) => [channel, event]);
    expect(calls).toContainEqual(["private-staff-riders", "queue.changed"]);
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0].riderId).toBeNull();
  });

  it("refuses a manager editing the owner", async () => {
    as(cafe.manager.id);
    expect((await updateStaffAction(START, form({ targetId: cafe.owner.id, fullName: "Hacked", role: "cashier" }))).message).toBe("You can't manage this account.");
    expect((await db.select().from(users).where(eq(users.id, cafe.owner.id)))[0].fullName).toBe("Olly Owner");
  });

  it("returns staff field errors", async () => {
    as(cafe.manager.id);
    expect(await createStaffAction(START, staffForm({ confirm: "nope" }))).toMatchObject({ fieldErrors: { confirm: "Passwords don't match." } });
    expect(await createStaffAction(START, staffForm({ email: "cara@t.test" }))).toMatchObject({ fieldErrors: { email: "An account with this email already exists." } });
  });
});
