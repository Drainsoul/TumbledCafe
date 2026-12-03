import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { cafeTables, notifications, orderStatusEvents, orders, payCodeFailures, users, walletPayCodes } from "@/lib/db/schema";
import { createPayCode } from "@/lib/services/pay-codes";
import { placePosOrder } from "@/lib/services/pos";
import { posInputSchema, type PosInput } from "@/lib/validation/pos";
import { ENSAYMADA_CENTS, NINE_AM, setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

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

const ELEVEN_PM = new Date("2026-12-03T15:00:00Z");

const input = (over: Record<string, unknown> = {}): PosInput =>
  posInputSchema.parse({
    lines: cafe.line(),
    fulfillment: "counter",
    name: "Jo",
    payment: "cash",
    expectedTotalCents: ENSAYMADA_CENTS,
    clientRequestId: crypto.randomUUID(),
    ...over,
  });

const issues = (raw: Record<string, unknown>) => {
  const parsed = posInputSchema.safeParse({ lines: cafe.line(), fulfillment: "counter", payment: "cash", expectedTotalCents: 0, clientRequestId: crypto.randomUUID(), ...raw });
  return parsed.success ? [] : parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
};
const row = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const failures = async () => (await db.select().from(payCodeFailures)).length;

describe("POS cash", () => {
  it("rings up a paid counter order, even after closing time", async () => {
    const result = await placePosOrder(db, input(), cafe.cashier, ELEVEN_PM);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.paidBy).toBeNull();
    const order = await row(result.order.id);
    expect(order).toMatchObject({
      channel: "pos",
      fulfillment: "counter",
      customerId: null,
      guestName: "Jo",
      paymentMethod: "cash",
      paymentStatus: "paid",
      placedById: cafe.cashier.id,
      paidById: cafe.cashier.id,
      totalCents: ENSAYMADA_CENTS,
    });
    expect(order.guestToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(order.paidAt).toEqual(ELEVEN_PM);
    expect(await cafe.stockLeft()).toBe(19);
    const [event] = await db.select().from(orderStatusEvents).where(eq(orderStatusEvents.orderId, order.id));
    expect([event.status, event.byUserId]).toEqual(["placed", cafe.cashier.id]);
  });

  it("needs an active table for a table order", async () => {
    await db.update(cafeTables).set({ isActive: false }).where(eq(cafeTables.id, cafe.tables[2].id));
    expect(await placePosOrder(db, input({ fulfillment: "table", tableId: cafe.tables[2].id }), cafe.cashier, NINE_AM)).toEqual({
      ok: false,
      problems: [{ field: "fulfillment", message: "That table isn't in use." }],
    });
    const ok = await placePosOrder(db, input({ fulfillment: "table", tableId: cafe.tables[0].id }), cafe.cashier, NINE_AM);
    expect(ok.ok && (await row(ok.order.id)).tableId).toBe(cafe.tables[0].id);
  });

  it("replays a double tap for the same cashier only", async () => {
    const same = input();
    const first = await placePosOrder(db, same, cafe.cashier, NINE_AM);
    const second = await placePosOrder(db, same, cafe.cashier, NINE_AM);
    expect(first.ok && second.ok && second.order.id === first.order.id).toBe(true);
    expect(await placePosOrder(db, same, cafe.cashier2, NINE_AM)).toEqual({ ok: false, problems: [{ message: "Something went wrong. Start a new sale." }] });
    expect(await db.select().from(orders)).toHaveLength(1);
  });

  it("won't replay a checkout order through the POS", async () => {
    const guest = await cafe.guestTableOrder();
    const [{ clientRequestId }] = await db.select({ clientRequestId: orders.clientRequestId }).from(orders).where(eq(orders.id, guest.id));
    expect(await placePosOrder(db, input({ clientRequestId }), cafe.cashier, NINE_AM)).toEqual({
      ok: false,
      problems: [{ message: "Something went wrong. Start a new sale." }],
    });
  });

  it("refuses a stale total", async () => {
    const result = await placePosOrder(db, input({ expectedTotalCents: 100 }), cafe.cashier, NINE_AM);
    expect(result).toMatchObject({ ok: false, problems: [{ message: "Prices changed. Check the new total and charge again." }] });
  });
});

describe("POS wallet", () => {
  it("charges the wallet whose pay code was read out, and sends a receipt", async () => {
    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    const result = await placePosOrder(db, input({ payment: "wallet", payCode: code, name: "" }), cafe.cashier, NINE_AM);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.paidBy).toEqual({ firstName: "Cara" });
    expect(result.change).toMatchObject({ customerId: cafe.cara.id, notified: true });
    expect(await row(result.order.id)).toMatchObject({ customerId: cafe.cara.id, guestName: null, guestToken: null, paymentMethod: "wallet", paymentStatus: "paid" });
    expect(await cafe.balance(cafe.cara.id)).toBe(1_000_000 - ENSAYMADA_CENTS);
    const [used] = await db.select().from(walletPayCodes);
    expect([used.usedAt, used.orderId]).toEqual([NINE_AM, result.order.id]);
    const [note] = await db.select().from(notifications).where(eq(notifications.userId, cafe.cara.id));
    expect([note.title, note.body]).toEqual(["Paid at the counter", `₱95.00 from your wallet for ${result.order.code}.`]);
  });

  it("keeps a typed call-out name on a wallet order", async () => {
    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    const result = await placePosOrder(db, input({ payment: "wallet", payCode: code, name: "Jo" }), cafe.cashier, NINE_AM);
    expect(result.ok && (await row(result.order.id)).guestName).toBe("Jo");
  });

  it("won't take the same code twice, and counts it as a wrong code", async () => {
    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    await placePosOrder(db, input({ payment: "wallet", payCode: code }), cafe.cashier, NINE_AM);
    expect(await placePosOrder(db, input({ payment: "wallet", payCode: code }), cafe.cashier, NINE_AM)).toEqual({
      ok: false,
      problems: [{ field: "payCode", message: "That code didn't work. Ask the customer to read it again, or to make a new one." }],
    });
    expect(await failures()).toBe(1);
    expect(await cafe.balance(cafe.cara.id)).toBe(1_000_000 - ENSAYMADA_CENTS);
  });

  it("records a wrong code even though nothing was written", async () => {
    const result = await placePosOrder(db, input({ payment: "wallet", payCode: "000000" }), cafe.cashier, NINE_AM);
    expect(result.ok).toBe(false);
    expect(await db.select().from(orders)).toEqual([]);
    expect(await failures()).toBe(1);
  });

  it("refuses a short wallet without burning the code or counting a failure", async () => {
    await db.update(users).set({ walletBalanceCents: 100 }).where(eq(users.id, cafe.cara.id));
    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    expect(await placePosOrder(db, input({ payment: "wallet", payCode: code }), cafe.cashier, NINE_AM)).toEqual({
      ok: false,
      problems: [{ field: "payCode", message: "Not enough in the customer's wallet. Take cash instead." }],
    });
    const [live] = await db.select().from(walletPayCodes).where(and(eq(walletPayCodes.code, code)));
    expect(live.usedAt).toBeNull();
    expect(await failures()).toBe(0);
    expect(await cafe.stockLeft()).toBe(20);
  });

  it("locks a cashier out after five wrong codes", async () => {
    for (let i = 0; i < 5; i++) await placePosOrder(db, input({ payment: "wallet", payCode: "000000" }), cafe.cashier, NINE_AM);
    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    expect(await placePosOrder(db, input({ payment: "wallet", payCode: code }), cafe.cashier, NINE_AM)).toEqual({
      ok: false,
      problems: [{ field: "payCode", message: "Too many wrong codes. Wait a few minutes, or take cash." }],
    });
  });
});

describe("POS review fixes", () => {
  it("doesn't extend a lockout: a locked attempt records no new failure", async () => {
    for (let i = 0; i < 5; i++) await placePosOrder(db, input({ payment: "wallet", payCode: "000000" }), cafe.cashier, NINE_AM);
    expect(await failures()).toBe(5);
    const { code } = await createPayCode(db, cafe.cara.id, NINE_AM);
    await placePosOrder(db, input({ payment: "wallet", payCode: code }), cafe.cashier, NINE_AM);
    await placePosOrder(db, input({ payment: "wallet", payCode: code }), cafe.cashier, NINE_AM);
    expect(await failures()).toBe(5);
  });

  it("won't hand back an earlier sale for a ticket that changed since", async () => {
    const first = input();
    const result = await placePosOrder(db, first, cafe.cashier, NINE_AM);
    if (!result.ok) throw new Error("first sale failed");
    const changed = { ...first, lines: cafe.line(2), expectedTotalCents: 2 * ENSAYMADA_CENTS };
    expect(await placePosOrder(db, changed, cafe.cashier, NINE_AM)).toEqual({
      ok: false,
      problems: [{ message: `This sale already went through as ${result.order.code}. Start a new sale for anything you added.` }],
    });
    expect(await db.select().from(orders)).toHaveLength(1);
  });
});

describe("posInputSchema", () => {
  it("asks for what each payment needs", () => {
    expect(issues({ name: "" })).toEqual([{ path: "name", message: "Enter a name for the call-out." }]);
    expect(issues({ payment: "wallet" })).toEqual([{ path: "payCode", message: "Enter the customer's 6-digit pay code." }]);
    expect(issues({ name: "Jo", fulfillment: "table" })).toEqual([{ path: "tableId", message: "Choose a table." }]);
    expect(issues({ name: "Jo", lines: [] })).toEqual([{ path: "lines", message: "The ticket is empty." }]);
  });
});
