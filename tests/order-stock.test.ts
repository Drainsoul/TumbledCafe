import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { inventoryItems, orders, stockMovements } from "@/lib/db/schema";
import { createCategory, createProduct } from "@/lib/services/catalog";
import {
  archiveItem,
  createItem,
  deductStockForOrder,
  getItem,
  restoreStockForOrder,
  setProductRecipe,
} from "@/lib/services/inventory";
import { productInputSchema } from "@/lib/validation/catalog";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let categoryId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  categoryId = (await createCategory(db, { name: "Coffee", sortOrder: 0 })).id;
});
afterEach(async () => {
  await close();
});

const product = async (name: string) =>
  (
    await createProduct(
      db,
      productInputSchema.parse({
        categoryId,
        name,
        description: "",
        price: "100",
        isAvailable: true,
        imageKey: null,
        optionGroups: [],
      }),
    )
  ).id;

const item = (name: string, openingQty: number) =>
  createItem(db, { name, unit: "ml", lowStockThreshold: 0, openingQty }, null);

const onHand = async (id: string) => (await getItem(db, id))!.qtyOnHand;

/** Spanish Latte uses 180 ml milk, Iced Mocha 150 ml. */
async function setup(milkQty: number) {
  const milk = await item("Fresh milk", milkQty);
  const latte = await product("Spanish Latte");
  const mocha = await product("Iced Mocha");
  await db.transaction((tx) => setProductRecipe(tx, latte, [{ itemId: milk.id, qtyPerUnit: 180 }]));
  await db.transaction((tx) => setProductRecipe(tx, mocha, [{ itemId: milk.id, qtyPerUnit: 150 }]));
  return { milk, latte, mocha };
}

/** A real guest order row: stock movements reference orders by foreign key. */
let orderSeq = 0;
async function newOrderId(): Promise<string> {
  orderSeq += 1;
  const [row] = await db
    .insert(orders)
    .values({
      code: `TC-T${String(orderSeq).padStart(3, "0")}`,
      guestName: "Test",
      guestToken: `token-${orderSeq}-${crypto.randomUUID()}`,
      channel: "qr",
      fulfillment: "counter",
      subtotalCents: 0,
      totalCents: 0,
      paymentMethod: "cash",
      paymentStatus: "unpaid",
      clientRequestId: crypto.randomUUID(),
    })
    .returning({ id: orders.id });
  return row.id;
}

describe("deductStockForOrder", () => {
  it("adds up the need across lines and refuses when short, leaving stock unchanged", async () => {
    const { milk, latte, mocha } = await setup(500);
    const lines = [
      { productId: latte, quantity: 2 },
      { productId: mocha, quantity: 1 },
    ];
    const orderId = await newOrderId();
    await expect(
      db.transaction((tx) => deductStockForOrder(tx, orderId, lines, null)),
    ).rejects.toMatchObject({ code: "OUT_OF_STOCK", message: "Spanish Latte is sold out right now." });
    expect(await onHand(milk.id)).toBe(500);
  });

  it("names the first short line in line order", async () => {
    const { latte } = await setup(500);
    const beans = await item("Beans", 1000);
    const toast = await product("Toast");
    await db.transaction((tx) => setProductRecipe(tx, toast, [{ itemId: beans.id, qtyPerUnit: 10 }]));
    const lines = [
      { productId: toast, quantity: 1 },
      { productId: latte, quantity: 3 },
    ];
    const orderId = await newOrderId();
    await expect(
      db.transaction((tx) => deductStockForOrder(tx, orderId, lines, null)),
    ).rejects.toMatchObject({ code: "OUT_OF_STOCK", message: "Spanish Latte is sold out right now." });
  });

  it("deducts the summed need and logs one order movement per item", async () => {
    const { milk, latte, mocha } = await setup(700);
    const orderId = await newOrderId();
    await db.transaction((tx) =>
      deductStockForOrder(
        tx,
        orderId,
        [
          { productId: latte, quantity: 2 },
          { productId: mocha, quantity: 1 },
        ],
        null,
      ),
    );
    expect(await onHand(milk.id)).toBe(190);
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.orderId, orderId));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ reason: "order", delta: -510, qtyAfter: 190, itemId: milk.id });
  });

  it("ignores products without a recipe", async () => {
    const { milk } = await setup(100);
    const plain = await product("Water");
    const orderId = await newOrderId();
    await db.transaction((tx) => deductStockForOrder(tx, orderId, [{ productId: plain, quantity: 3 }], null));
    expect(await onHand(milk.id)).toBe(100);
    expect(await db.select().from(stockMovements).where(eq(stockMovements.orderId, orderId))).toHaveLength(0);
  });
});

describe("restoreStockForOrder", () => {
  it("returns stock to its starting amount and does nothing the second time", async () => {
    const { milk, latte, mocha } = await setup(700);
    const orderId = await newOrderId();
    await db.transaction((tx) =>
      deductStockForOrder(
        tx,
        orderId,
        [
          { productId: latte, quantity: 2 },
          { productId: mocha, quantity: 1 },
        ],
        null,
      ),
    );
    await db.transaction((tx) => restoreStockForOrder(tx, orderId, null));
    expect(await onHand(milk.id)).toBe(700);
    await db.transaction((tx) => restoreStockForOrder(tx, orderId, null));
    expect(await onHand(milk.id)).toBe(700);
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.orderId, orderId));
    expect(moves.map((m) => m.reason).sort()).toEqual(["cancel", "order"]);
  });

  it("still restores after the item was archived", async () => {
    const { milk, latte, mocha } = await setup(700);
    const orderId = await newOrderId();
    await db.transaction((tx) => deductStockForOrder(tx, orderId, [{ productId: latte, quantity: 2 }], null));
    await db.transaction((tx) => setProductRecipe(tx, latte, []));
    await db.transaction((tx) => setProductRecipe(tx, mocha, []));
    await archiveItem(db, milk.id);
    await db.transaction((tx) => restoreStockForOrder(tx, orderId, null));
    const [row] = await db.select().from(inventoryItems).where(eq(inventoryItems.id, milk.id));
    expect(row.qtyOnHand).toBe(700);
  });

  it("does nothing for an order that was never deducted", async () => {
    const { milk } = await setup(700);
    const orderId = await newOrderId();
    await db.transaction((tx) => restoreStockForOrder(tx, orderId, null));
    expect(await onHand(milk.id)).toBe(700);
    expect(await db.select().from(stockMovements).where(eq(stockMovements.orderId, orderId))).toHaveLength(0);
  });

  it("is backed by unique indexes against a second order or cancel movement", async () => {
    const { milk, latte } = await setup(700);
    const orderId = await newOrderId();
    await db.transaction((tx) => deductStockForOrder(tx, orderId, [{ productId: latte, quantity: 1 }], null));
    await db.transaction((tx) => restoreStockForOrder(tx, orderId, null));
    for (const [reason, delta] of [["order", -1], ["cancel", 1]] as const) {
      await expect(
        db.insert(stockMovements).values({ itemId: milk.id, delta, reason, qtyAfter: 0, orderId }),
      ).rejects.toThrow();
    }
  });
});
