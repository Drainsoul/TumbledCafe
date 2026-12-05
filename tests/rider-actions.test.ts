import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import type { Cafe } from "./helpers/cafe";

/** Rider actions and route: the session decides the role, and changes publish only after commit. Session, cache and Pusher are faked. */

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

const { claimDeliveryAction, releaseDeliveryAction, pickUpDeliveryAction, markDeliveredAction } = await import("@/app/(site)/staff/rider/actions");
const { GET: getRiders } = await import("@/app/api/staff/riders/route");
const { publish } = await import("@/lib/realtime/server");
const { setupCafe } = await import("./helpers/cafe");
const { createTestDb } = await import("./helpers/db");
const { createUser } = await import("@/lib/services/users");

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;
let ownerId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  dbRef.current = db;
  cafe = await setupCafe(db);
  ownerId = (await createUser(db, { email: "owner@t.test", password: "brew12345", fullName: "Olly Owner", role: "owner" })).id;
  vi.mocked(publish).mockClear();
});
afterEach(async () => {
  session.current = null;
  await close();
});

const as = (id: string | null) => {
  session.current = id ? { user: { id } } : null;
};
const DENIED = { ok: false, message: "You don't have permission to do that." };
const SIGNED_OUT = { ok: false, message: "Please log in first." };

const refused = (): [string, () => string | null, unknown][] => [
  ["signed out", () => null, SIGNED_OUT],
  ["customer", () => cafe.cara.id, DENIED],
  ["cashier", () => cafe.cashier.id, DENIED],
  ["barista", () => cafe.barista.id, DENIED],
];
const allowed = (): [string, () => string][] => [
  ["rider", () => cafe.rider.id],
  ["manager", () => cafe.manager.id],
  ["owner", () => ownerId],
];

describe("rider actions", () => {
  it.each(refused())("refuse a %s", async (_, who, expected) => {
    const order = await cafe.readyDeliveryOrder();
    as(who());
    for (const action of [claimDeliveryAction, releaseDeliveryAction, pickUpDeliveryAction, markDeliveredAction]) {
      expect(await action({ orderId: order.id })).toEqual(expected);
    }
    expect(publish).not.toHaveBeenCalled();
  });

  it.each(allowed())("let a %s claim, release, pick up and deliver", async (_, who) => {
    const order = await cafe.readyDeliveryOrder();
    as(who());
    expect(await claimDeliveryAction({ orderId: order.id })).toEqual({ ok: true });
    expect(await releaseDeliveryAction({ orderId: order.id })).toEqual({ ok: true });
    expect(await claimDeliveryAction({ orderId: order.id })).toEqual({ ok: true });
    expect(await pickUpDeliveryAction({ orderId: order.id })).toEqual({ ok: true });
    expect(await markDeliveredAction({ orderId: order.id })).toEqual({ ok: true });
  });

  it("publish a claim to the riders, the kitchen and the customer, with nothing but the code", async () => {
    const order = await cafe.readyDeliveryOrder();
    as(cafe.rider.id);
    expect(await claimDeliveryAction({ orderId: order.id })).toEqual({ ok: true });
    const calls = vi.mocked(publish).mock.calls.map(([channel, event, data]) => [channel, event, data]);
    expect(calls).toEqual(
      expect.arrayContaining([
        ["private-staff-riders", "queue.changed", {}],
        ["private-staff-kitchen", "queue.changed", {}],
        [`private-user-${cafe.cara.id}`, "order.updated", { code: order.code }],
      ]),
    );
    expect(calls).not.toContainEqual([`private-user-${cafe.cara.id}`, "notification.created", {}]);
  });

  it("pass on a refusal message and publish nothing", async () => {
    const order = await cafe.readyDeliveryOrder();
    as(cafe.rider.id);
    await claimDeliveryAction({ orderId: order.id });
    vi.mocked(publish).mockClear();
    as(cafe.rider2.id);
    expect(await claimDeliveryAction({ orderId: order.id })).toEqual({ ok: false, message: `Order ${order.code} was already claimed by Rex.` });
    expect(publish).not.toHaveBeenCalled();
  });

  it("refuse bad input", async () => {
    as(cafe.rider.id);
    expect(await claimDeliveryAction({ orderId: "nope" })).toEqual({ ok: false, message: "Something went wrong. Refresh and try again." });
  });
});

describe("GET /api/staff/riders", () => {
  it("answers 401 signed out", async () => {
    as(null);
    expect((await getRiders()).status).toBe(401);
  });

  it.each([
    ["customer", () => cafe.cara.id],
    ["cashier", () => cafe.cashier.id],
    ["barista", () => cafe.barista.id],
  ])("answers 403 for a %s", async (_, who) => {
    as(who());
    expect((await getRiders()).status).toBe(403);
  });

  it.each(allowed())("serves the board to a %s, uncached", async (_, who) => {
    await cafe.readyDeliveryOrder();
    as(who());
    const response = await getRiders();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.claimable).toHaveLength(1);
  });
});
