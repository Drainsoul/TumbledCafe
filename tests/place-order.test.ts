import { count, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { cafeTables, inventoryItems, orderStatusEvents, orders, stockMovements, users, walletTransactions } from "@/lib/db/schema";
import { lineKey } from "@/lib/bag/bag";
import { createCategory, createProduct, getProductsForPricing, updateProduct } from "@/lib/services/catalog";
import { placeOrder, takenSlotCounts, type Actor } from "@/lib/services/checkout";
import { createItem } from "@/lib/services/inventory";
import { ensureSeedTables, ensureStoreSettings } from "@/lib/services/store";
import { createUser } from "@/lib/services/users";
import { productInputSchema } from "@/lib/validation/catalog";
import { checkoutInputSchema, type CheckoutInput } from "@/lib/validation/checkout";
import { createTestDb } from "./helpers/db";

// 2026-12-03 is a Thursday; Manila is UTC+8.
const NINE_AM = new Date("2026-12-03T01:00:00Z");
const TEN_PM = new Date("2026-12-03T14:00:00Z");
const manila = (iso: string) => new Date(`${iso}+08:00`);

let db: Db;
let close: () => Promise<void>;
let cara: Actor & {};
let ben: Actor & {};
let ids: { latte: string; size16: string; oat: string; ensaymada: string; ensaymadaItem: string };
let tables: { active: string; inactive: string; activeId: string };
let latteForm: ReturnType<typeof productInputSchema.parse>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  await ensureStoreSettings(db);
  await ensureSeedTables(db, 2);
  const [t1, t2] = await db.select().from(cafeTables).orderBy(cafeTables.number);
  await db.update(cafeTables).set({ isActive: false }).where(eq(cafeTables.id, t2.id));
  tables = { active: t1.qrToken, inactive: t2.qrToken, activeId: t1.id };

  const c = await createUser(db, { email: "cara@t.test", password: "brew12345", fullName: "Cara" });
  const b = await createUser(db, { email: "ben@t.test", password: "brew12345", fullName: "Ben" });
  cara = { id: c.id, fullName: c.fullName };
  ben = { id: b.id, fullName: b.fullName };

  const categoryId = (await createCategory(db, { name: "Coffee", sortOrder: 0 })).id;
  latteForm = productInputSchema.parse({
    categoryId,
    name: "Spanish Latte",
    description: "",
    price: "160",
    isAvailable: true,
    imageKey: null,
    optionGroups: [
      { name: "Size", minSelect: 1, maxSelect: 1, options: [{ name: "12 oz", priceDelta: "0", isDefault: true }, { name: "16 oz", priceDelta: "20", isDefault: false }] },
      { name: "Milk", minSelect: 1, maxSelect: 1, options: [{ name: "Fresh milk", priceDelta: "0", isDefault: true }, { name: "Oat milk", priceDelta: "30", isDefault: false }] },
    ],
  });
  const latte = await createProduct(db, latteForm);
  const options = (await getProductsForPricing(db, [latte.id])).get(latte.id)!.optionGroups.flatMap((g) => g.options);
  const item = await createItem(db, { name: "Ube ensaymada", unit: "pc", lowStockThreshold: 2, openingQty: 12 }, null);
  const ensaymada = await createProduct(
    db,
    productInputSchema.parse({
      categoryId,
      name: "Ube Ensaymada",
      description: "",
      price: "95",
      isAvailable: true,
      imageKey: null,
      optionGroups: [],
      recipe: [{ itemId: item.id, qtyPerUnit: "1" }],
    }),
  );
  ids = {
    latte: latte.id,
    size16: options.find((o) => o.name === "16 oz")!.id,
    oat: options.find((o) => o.name === "Oat milk")!.id,
    ensaymada: ensaymada.id,
    ensaymadaItem: item.id,
  };
});
afterEach(async () => {
  await close();
});

const bag = () => [
  { productId: ids.latte, optionIds: [ids.size16, ids.oat], quantity: 2 },
  { productId: ids.ensaymada, optionIds: [], quantity: 1 },
];

const delivery = (over: Partial<Record<string, unknown>> = {}): CheckoutInput =>
  checkoutInputSchema.parse({
    lines: bag(),
    fulfillment: "delivery",
    deliveryAddress: "12 Mabini St, Makati",
    contactPhone: "0917 123 4567",
    expectedTotalCents: 56400,
    clientRequestId: crypto.randomUUID(),
    ...over,
  });

const pickup = (at: Date, over: Partial<Record<string, unknown>> = {}): CheckoutInput =>
  checkoutInputSchema.parse({
    lines: [{ productId: ids.ensaymada, optionIds: [], quantity: 1 }],
    fulfillment: "scheduled_pickup",
    pickupSlotAt: at.toISOString(),
    expectedTotalCents: 9500,
    clientRequestId: crypto.randomUUID(),
    ...over,
  });

const atTable = (over: Partial<Record<string, unknown>> = {}): CheckoutInput =>
  checkoutInputSchema.parse({
    lines: [{ productId: ids.ensaymada, optionIds: [], quantity: 1 }],
    fulfillment: "table",
    tableToken: tables.active,
    guestName: "Ana",
    expectedTotalCents: 9500,
    clientRequestId: crypto.randomUUID(),
    ...over,
  });

const balance = async (id: string) => (await db.select({ b: users.walletBalanceCents }).from(users).where(eq(users.id, id)))[0].b;
const orderCount = async () => (await db.select({ n: count() }).from(orders))[0].n;
const movementCount = async () => (await db.select({ n: count() }).from(stockMovements).where(eq(stockMovements.reason, "order")))[0].n;
const ensaymadaLeft = async () =>
  (await db.select({ q: inventoryItems.qtyOnHand }).from(inventoryItems).where(eq(inventoryItems.id, ids.ensaymadaItem)))[0].q;

async function rawOrder(over: Partial<typeof orders.$inferInsert>) {
  await db.insert(orders).values({
    code: `TC-R${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    customerId: cara.id,
    channel: "online",
    fulfillment: "scheduled_pickup",
    subtotalCents: 100,
    totalCents: 100,
    paymentMethod: "wallet",
    paymentStatus: "paid",
    clientRequestId: crypto.randomUUID(),
    ...over,
  });
}

describe("placeOrder: delivery", () => {
  it("charges the wallet, deducts stock and records the order in one go", async () => {
    const result = await placeOrder(db, delivery(), cara, NINE_AM);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.code).toMatch(/^TC-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/);
    expect(result.order.guestToken).toBeNull();

    const [order] = await db.select().from(orders).where(eq(orders.id, result.order.id));
    expect(order).toMatchObject({
      customerId: cara.id,
      channel: "online",
      fulfillment: "delivery",
      subtotalCents: 51500,
      deliveryFeeCents: 4900,
      totalCents: 56400,
      paymentMethod: "wallet",
      paymentStatus: "paid",
      status: "placed",
      deliveryAddress: "12 Mabini St, Makati",
    });
    expect(await balance(cara.id)).toBe(1_000_000 - 56400);
    const payments = await db.select().from(walletTransactions).where(eq(walletTransactions.type, "payment"));
    expect(payments).toEqual([expect.objectContaining({ userId: cara.id, amountCents: -56400, orderId: order.id, balanceAfterCents: 943600 })]);
    expect(await ensaymadaLeft()).toBe(11);
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.orderId, order.id));
    expect(moves.map((m) => m.delta)).toEqual([-1]);
    const events = await db.select().from(orderStatusEvents).where(eq(orderStatusEvents.orderId, order.id));
    expect(events.map((e) => e.status)).toEqual(["placed"]);
  });

  it("returns the same order for a double submit and charges once", async () => {
    const input = delivery();
    const first = await placeOrder(db, input, cara, NINE_AM);
    const second = await placeOrder(db, input, cara, NINE_AM);
    expect(first.ok && second.ok && first.order.id === second.order.id).toBe(true);
    expect(await orderCount()).toBe(1);
    expect(await balance(cara.id)).toBe(1_000_000 - 56400);
  });

  it("never hands one person's order to someone replaying its request id", async () => {
    const input = delivery();
    await placeOrder(db, input, cara, NINE_AM);
    const replay = await placeOrder(db, input, ben, NINE_AM);
    expect(replay).toEqual({ ok: false, problems: [{ message: "Something went wrong. Reload checkout and try again." }] });
    expect(await orderCount()).toBe(1);
    expect(await balance(ben.id)).toBe(1_000_000);
  });
});

describe("placeOrder: wallet", () => {
  it("lets a balance that exactly covers the total reach zero", async () => {
    await db.update(users).set({ walletBalanceCents: 56400 }).where(eq(users.id, cara.id));
    expect((await placeOrder(db, delivery(), cara, NINE_AM)).ok).toBe(true);
    expect(await balance(cara.id)).toBe(0);
  });

  it("refuses one centavo short and writes nothing", async () => {
    await db.update(users).set({ walletBalanceCents: 56399 }).where(eq(users.id, cara.id));
    const result = await placeOrder(db, delivery(), cara, NINE_AM);
    expect(result).toMatchObject({ ok: false, problems: [{ message: "Not enough in your wallet." }] });
    expect(await orderCount()).toBe(0);
    expect(await movementCount()).toBe(0);
    expect(await ensaymadaLeft()).toBe(12);
    expect(await balance(cara.id)).toBe(56399);
  });
});

describe("placeOrder: guests and tables", () => {
  it("doesn't let guests order for delivery or pickup", async () => {
    expect(await placeOrder(db, delivery(), null, NINE_AM)).toMatchObject({
      ok: false,
      problems: [{ field: "fulfillment", message: "Log in to order for delivery or pickup." }],
    });
    expect(await placeOrder(db, pickup(manila("2026-12-03T10:00:00")), null, NINE_AM)).toMatchObject({ ok: false });
    expect(await orderCount()).toBe(0);
  });

  it("needs an active table for in-store orders", async () => {
    for (const tableToken of [tables.inactive, undefined]) {
      expect(await placeOrder(db, atTable({ tableToken }), null, NINE_AM)).toMatchObject({
        ok: false,
        problems: [{ field: "fulfillment", message: "Scan the QR code on your table to order in-store." }],
      });
    }
  });

  it("needs a guest's name for the call-out", async () => {
    expect(await placeOrder(db, atTable({ guestName: undefined }), null, NINE_AM)).toMatchObject({
      ok: false,
      problems: [{ field: "guestName", message: "Tell us your name for the call-out." }],
    });
  });

  it("takes a guest table order as unpaid cash with a private tracking token", async () => {
    const result = await placeOrder(db, atTable(), null, NINE_AM);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.guestToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const [order] = await db.select().from(orders).where(eq(orders.id, result.order.id));
    expect(order).toMatchObject({
      customerId: null,
      guestName: "Ana",
      channel: "qr",
      fulfillment: "table",
      tableId: tables.activeId,
      paymentMethod: "cash",
      paymentStatus: "unpaid",
      totalCents: 9500,
    });
    expect(await db.select().from(walletTransactions).where(eq(walletTransactions.type, "payment"))).toEqual([]);
    expect(await ensaymadaLeft()).toBe(11);
  });

  it("returns a guest's own order on a double submit", async () => {
    const input = atTable();
    const first = await placeOrder(db, input, null, NINE_AM);
    const second = await placeOrder(db, input, null, NINE_AM);
    expect(first.ok && second.ok && second.order.guestToken === first.order.guestToken).toBe(true);
    expect(await orderCount()).toBe(1);
  });

  it("never hands a POS order to a guest replaying its request id", async () => {
    const input = atTable();
    await rawOrder({ clientRequestId: input.clientRequestId, customerId: null, channel: "pos", fulfillment: "counter", guestName: "Jo", guestToken: "p".repeat(32), placedById: ben.id });
    expect(await placeOrder(db, input, null, NINE_AM)).toEqual({
      ok: false,
      problems: [{ message: "Something went wrong. Reload checkout and try again." }],
    });
  });

  it("caps open unpaid guest orders at three per table", async () => {
    for (let i = 0; i < 3; i++) expect((await placeOrder(db, atTable(), null, NINE_AM)).ok).toBe(true);
    expect(await placeOrder(db, atTable(), null, NINE_AM)).toMatchObject({
      ok: false,
      problems: [{ message: "This table already has orders waiting for payment. Please pay at the counter first." }],
    });
  });

  it("charges a signed-in customer's wallet at a table", async () => {
    const result = await placeOrder(db, atTable({ guestName: undefined, fulfillment: "counter" }), cara, NINE_AM);
    expect(result.ok).toBe(true);
    expect(await balance(cara.id)).toBe(1_000_000 - 9500);
  });
});

describe("placeOrder: hours and slots", () => {
  it("refuses delivery while closed but still books a pickup for tomorrow", async () => {
    expect(await placeOrder(db, delivery(), cara, TEN_PM)).toMatchObject({
      ok: false,
      problems: [{ field: "fulfillment", message: "We're closed right now. You can still book a pickup time." }],
    });
    expect((await placeOrder(db, pickup(manila("2026-12-04T07:00:00")), cara, TEN_PM)).ok).toBe(true);
  });

  it("refuses a slot that is already full", async () => {
    const slot = manila("2026-12-03T09:30:00");
    for (let i = 0; i < 10; i++) await rawOrder({ pickupSlotAt: slot });
    expect(await placeOrder(db, pickup(slot), cara, NINE_AM)).toMatchObject({
      ok: false,
      problems: [{ field: "pickupSlotAt", message: "That pickup time is no longer available. Choose another." }],
    });
    expect(await balance(cara.id)).toBe(1_000_000);
  });

  it("refuses a slot inside the prep lead time", async () => {
    expect(await placeOrder(db, pickup(manila("2026-12-03T09:15:00")), cara, NINE_AM)).toMatchObject({
      ok: false,
      problems: [{ field: "pickupSlotAt" }],
    });
  });

  it("counts live pickup orders per slot and ignores cancelled ones", async () => {
    const slot = manila("2026-12-03T10:00:00");
    await rawOrder({ pickupSlotAt: slot });
    await rawOrder({ pickupSlotAt: slot });
    await rawOrder({ pickupSlotAt: slot, status: "cancelled" });
    const counts = await takenSlotCounts(db, manila("2026-12-03T00:00:00"), manila("2026-12-05T00:00:00"));
    expect(counts.get(slot.getTime())).toBe(2);
  });
});

describe("placeOrder: what the customer saw", () => {
  it("refuses when the total changed since checkout opened, and returns the new quote", async () => {
    const result = await placeOrder(db, delivery({ expectedTotalCents: 56300 }), cara, NINE_AM);
    expect(result).toMatchObject({
      ok: false,
      problems: [{ message: "Prices changed since you opened checkout. Check the new total and place your order again." }],
      quote: { totalCents: 56400 },
    });
    expect(await orderCount()).toBe(0);
    expect(await balance(cara.id)).toBe(1_000_000);
  });

  it("flags a line saved before the product's options changed, and writes nothing", async () => {
    const stale = [ids.size16, ids.oat];
    await updateProduct(db, ids.latte, latteForm);
    const result = await placeOrder(db, delivery(), cara, NINE_AM);
    expect(result).toMatchObject({ ok: false, problems: [{ lineKey: lineKey(ids.latte, stale) }] });
    expect(await orderCount()).toBe(0);
    expect(await movementCount()).toBe(0);
  });

  it("tries a fresh order code when the first one is taken", async () => {
    await rawOrder({ code: "TC-AAAA" });
    const codes = ["TC-AAAA", "TC-BBBB"];
    const result = await placeOrder(db, delivery(), cara, NINE_AM, { newOrderCode: () => codes.shift()! });
    expect(result).toMatchObject({ ok: true, order: { code: "TC-BBBB" } });
    expect(await balance(cara.id)).toBe(1_000_000 - 56400);
  });
});

describe("placeOrder under real concurrency", () => {
  // Needs two real connections, which PGlite can't give. Runs once a Neon test branch exists (M8).
  it.todo("never lets two simultaneous orders overspend a wallet or the last unit of stock (Neon)");
});
