import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { inventoryItems, productIngredients, stockMovements, users } from "@/lib/db/schema";
import { archiveProduct, createCategory, createProduct } from "@/lib/services/catalog";
import {
  archiveItem,
  countItemsNeedingRestock,
  getStockSummary,
  createItem,
  getItem,
  listItems,
  listMovements,
  recordMovement,
  updateItem,
} from "@/lib/services/inventory";
import { ServiceError } from "@/lib/services/errors";
import { productInputSchema } from "@/lib/validation/catalog";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let userId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  const [user] = await db
    .insert(users)
    .values({ email: "mgr@example.com", passwordHash: "x", fullName: "Mia Manager", role: "manager" })
    .returning();
  userId = user.id;
});
afterEach(async () => {
  await close();
});

const item = (over: Partial<Parameters<typeof createItem>[1]> = {}) => ({
  name: "Oat milk",
  unit: "ml" as const,
  lowStockThreshold: 500,
  openingQty: 1000,
  ...over,
});

const restock = (amount: number) => ({ kind: "restock" as const, amount, note: null });

describe("inventory service", () => {
  it("writes an opening-stock movement when created with stock", async () => {
    const created = await createItem(db, item(), userId);
    expect(created.qtyOnHand).toBe(1000);
    const moves = await listMovements(db, created.id);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ delta: 1000, reason: "restock", qtyAfter: 1000, note: "Opening stock" });
  });

  it("writes no movement when created empty", async () => {
    const created = await createItem(db, item({ openingQty: 0 }), userId);
    expect(await listMovements(db, created.id)).toHaveLength(0);
  });

  it("records restock then waste, newest movement first", async () => {
    const { id } = await createItem(db, item(), userId);
    await recordMovement(db, id, restock(500), userId);
    const result = await recordMovement(db, id, { kind: "waste", amount: 200, note: "Spilled" }, userId);
    expect(result.qtyAfter).toBe(1300);
    const moves = await listMovements(db, id);
    expect(moves.map((m) => [m.reason, m.delta])).toEqual([
      ["waste", -200],
      ["restock", 500],
      ["restock", 1000],
    ]);
    expect(moves.every((m) => m.byName === "Mia Manager")).toBe(true);
  });

  it("refuses waste beyond stock and changes nothing", async () => {
    const { id } = await createItem(db, item({ openingQty: 1300 }), userId);
    await expect(recordMovement(db, id, { kind: "waste", amount: 5000, note: null }, userId)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Only 1,300 ml on hand.",
    });
    expect((await getItem(db, id))?.qtyOnHand).toBe(1300);
    expect(await listMovements(db, id)).toHaveLength(1);
  });

  it("records an adjustment as a delta and refuses a no-op count", async () => {
    const { id } = await createItem(db, item({ openingQty: 1300 }), userId);
    const adjust = { kind: "adjust" as const, amount: 1250, note: null };
    expect((await recordMovement(db, id, adjust, userId)).qtyAfter).toBe(1250);
    const [latest] = await listMovements(db, id);
    expect(latest).toMatchObject({ delta: -50, reason: "adjust", qtyAfter: 1250 });
    await expect(recordMovement(db, id, adjust, userId)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "That's already the count on hand.",
    });
  });

  it("refuses a restock above the maximum", async () => {
    const { id } = await createItem(db, item({ openingQty: 9_999_000 }), userId);
    await expect(recordMovement(db, id, restock(2000), userId)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "That would be more than 10,000,000 ml on hand.",
    });
    expect((await getItem(db, id))?.qtyOnHand).toBe(9_999_000);
  });

  it("refuses a duplicate active name", async () => {
    await createItem(db, item(), userId);
    const error = await createItem(db, item({ name: "oat MILK" }), userId).catch((e) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect(error).toMatchObject({ code: "CONFLICT", message: "You already have an item called oat MILK." });
  });

  it("reports NOT_FOUND for a missing item", async () => {
    await expect(
      recordMovement(db, "00000000-0000-4000-8000-000000000000", restock(1), userId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lists statuses and counts items needing restock", async () => {
    await createItem(db, item({ name: "Beans", unit: "g", lowStockThreshold: 100, openingQty: 5000 }), userId);
    await createItem(db, item({ name: "Cups", unit: "pc", lowStockThreshold: 50, openingQty: 20 }), userId);
    await createItem(db, item({ name: "Ice", unit: "g", lowStockThreshold: 50, openingQty: 0 }), userId);
    const rows = await listItems(db);
    expect(rows.map((r) => [r.name, r.status, r.usedIn])).toEqual([
      ["Beans", "ok", 0],
      ["Cups", "low", 0],
      ["Ice", "out", 0],
    ]);
    expect(await countItemsNeedingRestock(db)).toBe(2);
    expect(await getStockSummary(db)).toEqual({ total: 3, needRestock: 2 });
  });

  it("refuses to archive an item a live product uses, then allows it once the product is archived", async () => {
    const { id } = await createItem(db, item(), userId);
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    const product = await createProduct(
      db,
      productInputSchema.parse({
        categoryId: coffee.id,
        name: "Spanish Latte",
        description: "Espresso and milk",
        price: "160",
        isAvailable: true,
        imageKey: null,
        optionGroups: [],
      }),
    );
    await db.insert(productIngredients).values({ productId: product.id, itemId: id, qtyPerUnit: 200 });

    expect((await listItems(db))[0].usedIn).toBe(1);
    await expect(archiveItem(db, id)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Remove it from these recipes first: Spanish Latte.",
    });

    await archiveProduct(db, product.id);
    await archiveItem(db, id);
    expect(await listItems(db)).toEqual([]);
    expect(await getItem(db, id)).toBeNull();
    const [row] = await db.select().from(inventoryItems).where(eq(inventoryItems.id, id));
    expect(row.isArchived).toBe(true);
    expect(await db.select().from(stockMovements)).toHaveLength(1);
  });
});

describe("updateItem", () => {
  it("renames, changes the threshold and keeps the unit", async () => {
    const created = await createItem(db, item(), userId);
    const updated = await updateItem(db, created.id, { name: "Oat drink", lowStockThreshold: 300 });
    expect(updated).toMatchObject({ name: "Oat drink", lowStockThreshold: 300, unit: "ml", qtyOnHand: 1000 });
  });

  it("throws NOT_FOUND for a missing item", async () => {
    await expect(
      updateItem(db, "00000000-0000-4000-8000-000000000000", { name: "X", lowStockThreshold: 1 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("throws CONFLICT for a duplicate name", async () => {
    await createItem(db, item({ name: "Fresh milk" }), userId);
    const other = await createItem(db, item({ name: "Oat milk" }), userId);
    await expect(updateItem(db, other.id, { name: "Fresh milk", lowStockThreshold: 1 })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});
