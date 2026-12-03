import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { cafeTables } from "@/lib/db/schema";
import { canSubscribe } from "@/lib/realtime/channels";
import { createCategory, createProduct } from "@/lib/services/catalog";
import { placeOrder, type Actor } from "@/lib/services/checkout";
import { cancelOrder } from "@/lib/services/operations";
import { getOrderByGuestToken, getOrderForCustomer, guestTokenExists, listOrdersForCustomer } from "@/lib/services/orders";
import { ensureSeedTables, ensureStoreSettings } from "@/lib/services/store";
import { createUser } from "@/lib/services/users";
import { productInputSchema } from "@/lib/validation/catalog";
import { checkoutInputSchema } from "@/lib/validation/checkout";
import { createTestDb } from "./helpers/db";

const NINE_AM = new Date("2026-12-03T01:00:00Z");

let db: Db;
let close: () => Promise<void>;
let cara: NonNullable<Actor>;
let ben: NonNullable<Actor>;
let ensaymada: string;
let tableToken: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  await ensureStoreSettings(db);
  await ensureSeedTables(db, 5);
  tableToken = (await db.select().from(cafeTables).orderBy(cafeTables.number)).at(-1)!.qrToken;
  const c = await createUser(db, { email: "cara@t.test", password: "brew12345", fullName: "Cara" });
  const b = await createUser(db, { email: "ben@t.test", password: "brew12345", fullName: "Ben" });
  cara = { id: c.id, fullName: c.fullName };
  ben = { id: b.id, fullName: b.fullName };
  const categoryId = (await createCategory(db, { name: "Pastries", sortOrder: 0 })).id;
  ensaymada = (
    await createProduct(
      db,
      productInputSchema.parse({ categoryId, name: "Ube Ensaymada", description: "", price: "95", isAvailable: true, imageKey: null, optionGroups: [] }),
    )
  ).id;
});
afterEach(async () => {
  await close();
});

async function order(actor: Actor, quantity = 1) {
  const result = await placeOrder(
    db,
    checkoutInputSchema.parse({
      lines: [{ productId: ensaymada, optionIds: [], quantity }],
      fulfillment: "table",
      tableToken,
      guestName: actor ? undefined : "Ana",
      notes: "No cheese please",
      expectedTotalCents: 9500 * quantity,
      clientRequestId: crypto.randomUUID(),
    }),
    actor,
    NINE_AM,
  );
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.order;
}

describe("order reads", () => {
  it("shows an order to the account that placed it", async () => {
    const placed = await order(cara, 2);
    const view = await getOrderForCustomer(db, placed.code, cara.id);
    expect(view).toMatchObject({
      code: placed.code,
      status: "placed",
      fulfillment: "table",
      tableNumber: 5,
      notes: "No cheese please",
      paymentMethod: "wallet",
      paymentStatus: "paid",
      subtotalCents: 19000,
      totalCents: 19000,
      items: [{ productName: "Ube Ensaymada", optionSummary: "", unitPriceCents: 9500, quantity: 2, lineTotalCents: 19000 }],
    });
    expect(view?.events.map((e) => e.status)).toEqual(["placed"]);
  });

  it("shows why an order was cancelled", async () => {
    const placed = await order(cara);
    await cancelOrder(db, { code: placed.code, reason: "Changed my mind" }, { kind: "customer", userId: cara.id });
    expect(await getOrderForCustomer(db, placed.code, cara.id)).toMatchObject({ status: "cancelled", cancelReason: "Changed my mind", paymentStatus: "refunded" });
  });

  it("hides an order from every other account", async () => {
    const placed = await order(cara);
    expect(await getOrderForCustomer(db, placed.code, ben.id)).toBeNull();
  });

  it("finds a guest order only by its private token", async () => {
    const guest = await order(null);
    const view = await getOrderByGuestToken(db, guest.guestToken!);
    expect(view).toMatchObject({ code: guest.code, guestName: "Ana", paymentMethod: "cash", paymentStatus: "unpaid" });
    expect(await getOrderByGuestToken(db, "x".repeat(32))).toBeNull();
    expect(await getOrderForCustomer(db, guest.code, cara.id)).toBeNull();
  });

  it("lists an account's orders newest first with item counts", async () => {
    const first = await order(cara, 1);
    const second = await order(cara, 3);
    await order(ben);
    const list = await listOrdersForCustomer(db, cara.id);
    expect(list.map((o) => [o.code, o.itemCount])).toEqual([
      [second.code, 3],
      [first.code, 1],
    ]);
  });
});

describe("guest order channel", () => {
  it("lets a guest subscribe to their own order's channel, and nothing else", async () => {
    const guest = await order(null);
    const check = (t: string) => guestTokenExists(db, t);
    expect(await canSubscribe(`private-order-${guest.guestToken}`, null, check)).toBe(true);
    expect(await canSubscribe(`private-order-${"y".repeat(32)}`, null, check)).toBe(false);
  });
});
