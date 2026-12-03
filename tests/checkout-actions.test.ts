import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import { cafeTables, orders, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers/db";

/** Checkout actions take the buyer from the session, never from the request. Only the session cookie is faked. */

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
const dbRef = vi.hoisted(() => ({ current: null as unknown }));
const redirects = vi.hoisted(() => ({ to: [] as string[] }));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => session.current), signIn: vi.fn(), signOut: vi.fn(), handlers: {} }));
vi.mock("@/lib/db", async (importOriginal) => ({ ...(await importOriginal<object>()), getDb: () => dbRef.current }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<object>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    redirects.to.push(to);
    throw new Error("NEXT_REDIRECT");
  }),
}));

const { placeOrderAction, quoteCheckoutAction } = await import("@/app/(site)/checkout/actions");
const { updateTag } = await import("next/cache");
const { createUser } = await import("@/lib/services/users");
const { createCategory, createProduct } = await import("@/lib/services/catalog");
const { ensureSeedTables, ensureStoreSettings } = await import("@/lib/services/store");
const { productInputSchema } = await import("@/lib/validation/catalog");

let db: Db;
let close: () => Promise<void>;
let ids: { cara: string; ben: string; product: string; tableToken: string };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T01:00:00Z")); // 09:00 Thursday in Manila
  ({ db, close } = await createTestDb());
  dbRef.current = db;
  redirects.to = [];
  vi.mocked(updateTag).mockClear();
  await ensureStoreSettings(db);
  await ensureSeedTables(db, 1);
  const cara = await createUser(db, { email: "cara@t.test", password: "brew12345", fullName: "Cara" });
  const ben = await createUser(db, { email: "ben@t.test", password: "brew12345", fullName: "Ben" });
  const categoryId = (await createCategory(db, { name: "Pastries", sortOrder: 0 })).id;
  const product = await createProduct(
    db,
    productInputSchema.parse({ categoryId, name: "Ube Ensaymada", description: "", price: "95", isAvailable: true, imageKey: null, optionGroups: [] }),
  );
  const [table] = await db.select().from(cafeTables);
  ids = { cara: cara.id, ben: ben.id, product: product.id, tableToken: table.qrToken };
});
afterEach(async () => {
  session.current = null;
  vi.useRealTimers();
  await close();
});

const deliveryInput = (over: Record<string, unknown> = {}) => ({
  lines: [{ productId: ids.product, optionIds: [], quantity: 1 }],
  fulfillment: "delivery",
  deliveryAddress: "12 Mabini St, Makati",
  contactPhone: "0917 123 4567",
  expectedTotalCents: 9500 + 4900,
  clientRequestId: crypto.randomUUID(),
  ...over,
});

const tableInput = (over: Record<string, unknown> = {}) => ({
  lines: [{ productId: ids.product, optionIds: [], quantity: 1 }],
  fulfillment: "table",
  tableToken: ids.tableToken,
  guestName: "Ana",
  expectedTotalCents: 9500,
  clientRequestId: crypto.randomUUID(),
  ...over,
});

const allOrders = () => db.select().from(orders);

describe("placeOrderAction", () => {
  it("places a signed-in delivery order and goes to its page", async () => {
    session.current = { user: { id: ids.cara } };
    await expect(placeOrderAction(deliveryInput())).rejects.toThrow("NEXT_REDIRECT");
    const [order] = await allOrders();
    expect(redirects.to).toEqual([`/orders/${order.code}?placed=1`]);
    expect(order.customerId).toBe(ids.cara);
    expect(updateTag).toHaveBeenCalledWith("menu");
  });

  it("sends a guest at a table to the private tracking page", async () => {
    await expect(placeOrderAction(tableInput())).rejects.toThrow("NEXT_REDIRECT");
    const [order] = await allOrders();
    expect(redirects.to).toEqual([`/track/${order.guestToken}?placed=1`]);
  });

  it("asks a guest to log in for delivery and writes nothing", async () => {
    expect(await placeOrderAction(deliveryInput())).toEqual({
      ok: false,
      problems: [{ field: "fulfillment", message: "Log in to order for delivery or pickup." }],
    });
    expect(await allOrders()).toEqual([]);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("ignores any customer id smuggled into the request", async () => {
    session.current = { user: { id: ids.cara } };
    await expect(placeOrderAction({ ...deliveryInput(), customerId: ids.ben })).rejects.toThrow("NEXT_REDIRECT");
    const [order] = await allOrders();
    expect(order.customerId).toBe(ids.cara);
    const [ben] = await db.select().from(users).where(eq(users.id, ids.ben));
    expect(ben.walletBalanceCents).toBe(1_000_000);
  });

  it("treats a deactivated account as a guest", async () => {
    await db.update(users).set({ isActive: false }).where(eq(users.id, ids.cara));
    session.current = { user: { id: ids.cara } };
    expect(await placeOrderAction(deliveryInput())).toMatchObject({ ok: false, problems: [{ message: "Log in to order for delivery or pickup." }] });
  });

  it("turns invalid input into field problems", async () => {
    session.current = { user: { id: ids.cara } };
    expect(await placeOrderAction(deliveryInput({ deliveryAddress: "" }))).toEqual({
      ok: false,
      problems: [{ field: "deliveryAddress", message: "Enter your delivery address." }],
    });
    expect(await placeOrderAction("nonsense")).toMatchObject({ ok: false });
  });
});

describe("quoteCheckoutAction", () => {
  it("prices the bag on the server", async () => {
    const quote = await quoteCheckoutAction({ lines: [{ productId: ids.product, optionIds: [], quantity: 2 }], fulfillment: "delivery" });
    expect(quote).toMatchObject({ subtotalCents: 19000, deliveryFeeCents: 4900, totalCents: 23900, problems: [] });
  });

  it("returns an empty quote with a problem for nonsense input", async () => {
    expect(await quoteCheckoutAction({ lines: "x", fulfillment: "boat" })).toEqual({
      lines: [],
      subtotalCents: 0,
      deliveryFeeCents: 0,
      totalCents: 0,
      problems: [{ message: "Your bag couldn't be read. Reload the page and try again." }],
    });
  });
});
