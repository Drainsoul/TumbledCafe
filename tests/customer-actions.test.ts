import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, orders } from "@/lib/db/schema";
import type { Cafe } from "./helpers/cafe";

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
const dbRef = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => session.current), signIn: vi.fn(), signOut: vi.fn(), handlers: {} }));
vi.mock("@/lib/db", async (importOriginal) => ({ ...(await importOriginal<object>()), getDb: () => dbRef.current }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<object>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("@/lib/realtime/server", () => ({ publish: vi.fn(async () => {}), getPusher: () => null }));

const { cancelGuestOrderAction, cancelMyOrderAction } = await import("@/app/(site)/orders/actions");
const { markAllNotificationsReadAction, markNotificationReadAction } = await import("@/app/(site)/notifications/actions");
const { createPayCodeAction } = await import("@/app/(site)/wallet/actions");
const { GET: getSummary } = await import("@/app/api/notifications/summary/route");
const { updateTag } = await import("next/cache");
const { publish } = await import("@/lib/realtime/server");
const { addNotification } = await import("@/lib/services/notifications");
const { setupCafe, ENSAYMADA_CENTS } = await import("./helpers/cafe");
const { createTestDb } = await import("./helpers/db");

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T01:00:00Z"));
  ({ db, close } = await createTestDb());
  dbRef.current = db;
  cafe = await setupCafe(db);
  vi.mocked(updateTag).mockClear();
  vi.mocked(publish).mockClear();
});
afterEach(async () => {
  session.current = null;
  vi.useRealTimers();
  await close();
});

const as = (id: string | null) => {
  session.current = id ? { user: { id } } : null;
};
const published = () => vi.mocked(publish).mock.calls.map(([channel, event, data]) => [channel, event, data]);
const status = async (id: string) => (await db.select({ s: orders.status }).from(orders).where(eq(orders.id, id)))[0].s;

describe("customer cancel", () => {
  it("cancels my placed order, refunds it and tells the kitchen", async () => {
    const order = await cafe.customerTableOrder();
    as(cafe.cara.id);
    expect(await cancelMyOrderAction({ code: order.code, reason: "Changed my mind" })).toEqual({ ok: true, refundedCents: ENSAYMADA_CENTS });
    expect(published()).toContainEqual(["private-staff-kitchen", "queue.changed", {}]);
    expect(updateTag).toHaveBeenCalledWith("menu");
  });

  it("can't touch someone else's order, or act signed out", async () => {
    const order = await cafe.customerTableOrder();
    as(cafe.ben.id);
    expect(await cancelMyOrderAction({ code: order.code })).toEqual({ ok: false, message: "That order no longer exists." });
    as(null);
    expect(await cancelMyOrderAction({ code: order.code })).toEqual({ ok: false, message: "Please log in first." });
    expect(await status(order.id)).toBe("placed");
  });

  it("lets a guest cancel with the private token, signed out", async () => {
    const order = await cafe.guestTableOrder();
    expect(await cancelGuestOrderAction({ token: "x".repeat(32) })).toEqual({ ok: false, message: "That order no longer exists." });
    expect(await cancelGuestOrderAction({ token: order.guestToken })).toEqual({ ok: true });
    expect(published()).toContainEqual([`private-order-${order.guestToken}`, "order.updated", { code: order.code }]);
    expect(await status(order.id)).toBe("cancelled");
  });
});

describe("pay code action", () => {
  it("needs a signed-in account", async () => {
    expect(await createPayCodeAction()).toEqual({ ok: false, message: "Please log in first." });
    as(cafe.cara.id);
    expect(await createPayCodeAction()).toMatchObject({ ok: true, code: expect.stringMatching(/^[0-9]{6}$/), expiresAt: "2026-12-03T01:05:00.000Z" });
  });
});

describe("notifications", () => {
  beforeEach(async () => {
    for (const userId of [cafe.cara.id, cafe.cara.id, cafe.ben.id]) {
      await addNotification(db, { userId, orderId: null, kind: "status", title: "T", body: "B" });
    }
  });

  it("marks only my own notifications read", async () => {
    const [bens] = await db.select().from(notifications).where(eq(notifications.userId, cafe.ben.id));
    as(cafe.cara.id);
    expect(await markNotificationReadAction({ id: bens.id })).toEqual({ ok: true, unread: 2 });
    expect(await markAllNotificationsReadAction()).toEqual({ ok: true, unread: 0 });
    as(cafe.ben.id);
    expect(await markAllNotificationsReadAction()).toEqual({ ok: true, unread: 0 });
    as(null);
    expect(await markAllNotificationsReadAction()).toEqual({ ok: false, message: "Please log in first." });
  });

  it("serves the summary to the signed-in account only", async () => {
    as(null);
    expect((await getSummary()).status).toBe(401);
    as(cafe.cara.id);
    const response = await getSummary();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.unread).toBe(2);
    expect(body.latest).toHaveLength(2);
    expect(typeof body.latest[0].createdAt).toBe("string");
  });
});
