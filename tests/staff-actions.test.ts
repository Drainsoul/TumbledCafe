import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import type { Cafe } from "./helpers/cafe";

/** Staff actions take the staff member from the session and publish only after commit. Only the session, cache and Pusher are faked. */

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

const { advanceOrderAction, collectAndHandOverAction, markPaidAction, staffCancelAction } = await import("@/app/(site)/staff/actions");
const { placePosAction, quotePosAction } = await import("@/app/(site)/staff/pos/actions");
const { placeOrderAction } = await import("@/app/(site)/checkout/actions");
const { GET: getQueue } = await import("@/app/api/staff/queue/route");
const { updateTag } = await import("next/cache");
const { publish } = await import("@/lib/realtime/server");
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
const DENIED = { ok: false, message: "You don't have permission to do that." };

describe("staff order actions", () => {
  it("refuse customers and signed-out visitors", async () => {
    const order = await cafe.customerTableOrder();
    as(cafe.cara.id);
    expect(await advanceOrderAction({ orderId: order.id, from: "placed" })).toEqual(DENIED);
    expect(await markPaidAction({ orderId: order.id })).toEqual(DENIED);
    expect(await collectAndHandOverAction({ orderId: order.id })).toEqual(DENIED);
    expect(await staffCancelAction({ orderId: order.id, reason: "Customer asked" })).toEqual(DENIED);
    as(null);
    expect(await advanceOrderAction({ orderId: order.id, from: "placed" })).toEqual({ ok: false, message: "Please log in first." });
    expect(publish).not.toHaveBeenCalled();
  });

  it("moves an order and tells the kitchen and the customer, with nothing but the code", async () => {
    const order = await cafe.customerTableOrder();
    as(cafe.barista.id);
    expect(await advanceOrderAction({ orderId: order.id, from: "placed" })).toEqual({ ok: true });
    expect(published()).toEqual([
      ["private-staff-kitchen", "queue.changed", {}],
      [`private-user-${cafe.cara.id}`, "order.updated", { code: order.code }],
      [`private-user-${cafe.cara.id}`, "notification.created", {}],
    ]);
  });

  it("publishes a guest's update on their private order channel", async () => {
    const order = await cafe.guestTableOrder();
    as(cafe.cashier.id);
    expect(await markPaidAction({ orderId: order.id })).toEqual({ ok: true });
    expect(published()).toContainEqual([`private-order-${order.guestToken}`, "order.updated", { code: order.code }]);
  });

  it("keeps baristas off the cash", async () => {
    const order = await cafe.guestTableOrder();
    as(cafe.barista.id);
    expect(await markPaidAction({ orderId: order.id })).toEqual(DENIED);
  });

  it("returns the service's refusal and publishes nothing", async () => {
    const order = await cafe.customerTableOrder();
    as(cafe.barista.id);
    await advanceOrderAction({ orderId: order.id, from: "placed" });
    vi.mocked(publish).mockClear();
    expect(await advanceOrderAction({ orderId: order.id, from: "placed" })).toEqual({ ok: false, message: `Order ${order.code} was already moved to Preparing.` });
    expect(publish).not.toHaveBeenCalled();
  });

  it("refreshes the menu when a cancel puts stock back", async () => {
    const order = await cafe.customerTableOrder();
    as(cafe.barista.id);
    expect(await staffCancelAction({ orderId: order.id, reason: "Out of an ingredient" })).toEqual({ ok: true });
    expect(updateTag).toHaveBeenCalledWith("menu");
  });

  it("turns nonsense input into a friendly message", async () => {
    as(cafe.barista.id);
    expect(await advanceOrderAction({ orderId: "nope", from: "placed" })).toEqual({ ok: false, message: "Something went wrong. Refresh and try again." });
  });
});

describe("queue endpoint", () => {
  it("serves the board to kitchen roles only", async () => {
    await cafe.guestTableOrder();
    as(null);
    expect((await getQueue()).status).toBe(401);
    as(cafe.cara.id);
    expect((await getQueue()).status).toBe(403);
    as(cafe.barista.id);
    const barista = await getQueue();
    expect(barista.status).toBe(200);
    expect(barista.headers.get("Cache-Control")).toBe("no-store");
    const body = await barista.json();
    expect(body).toMatchObject({ now: "2026-12-03T01:00:00.000Z", viewer: { canHandOver: false } });
    expect(body.orders).toHaveLength(1);
    as(cafe.cashier.id);
    expect((await (await getQueue()).json()).viewer.canHandOver).toBe(true);
  });
});

describe("POS actions", () => {
  const sale = () => ({
    lines: cafe.line(),
    fulfillment: "counter",
    name: "Jo",
    payment: "cash",
    expectedTotalCents: ENSAYMADA_CENTS,
    clientRequestId: crypto.randomUUID(),
  });

  it("are for cash roles only", async () => {
    as(cafe.barista.id);
    expect(await placePosAction(sale())).toEqual({ ok: false, problems: [{ message: "You don't have permission to do that." }] });
    expect(await quotePosAction({ lines: cafe.line(), fulfillment: "counter" })).toMatchObject({ totalCents: 0, problems: [{ message: "You don't have permission to do that." }] });
  });

  it("ring up a sale, refresh the menu and tell the kitchen", async () => {
    as(cafe.cashier.id);
    const result = await placePosAction(sale());
    expect(result).toMatchObject({ ok: true, order: { code: expect.stringMatching(/^TC-/) }, paidBy: null });
    expect(result).not.toHaveProperty("change");
    expect(updateTag).toHaveBeenCalledWith("menu");
    expect(published()).toContainEqual(["private-staff-kitchen", "queue.changed", {}]);
  });

  it("quote the ticket on the server", async () => {
    as(cafe.cashier.id);
    expect(await quotePosAction({ lines: cafe.line(2), fulfillment: "table" })).toMatchObject({ subtotalCents: 2 * ENSAYMADA_CENTS, deliveryFeeCents: 0, problems: [] });
    expect(await quotePosAction({ lines: "x" })).toMatchObject({ problems: [{ message: "The ticket couldn't be read." }] });
  });
});

describe("checkout", () => {
  it("tells the kitchen about a new order before redirecting", async () => {
    await expect(
      placeOrderAction({
        lines: cafe.line(),
        fulfillment: "table",
        tableToken: cafe.tables[0].qrToken,
        guestName: "Ana",
        expectedTotalCents: ENSAYMADA_CENTS,
        clientRequestId: crypto.randomUUID(),
      }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(published()).toEqual([["private-staff-kitchen", "queue.changed", {}]]);
  });
});
