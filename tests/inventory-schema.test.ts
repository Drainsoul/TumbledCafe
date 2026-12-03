import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { categories, inventoryItems, productIngredients, products, stockMovements } from "@/lib/db/schema";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close();
});

async function seedItem(name = "Oat milk") {
  const [item] = await db.insert(inventoryItems).values({ name, unit: "ml" }).returning();
  return item;
}

describe("inventory constraints", () => {
  it("refuses a negative quantity on hand", async () => {
    await expect(
      db.insert(inventoryItems).values({ name: "Oat milk", unit: "ml", qtyOnHand: -1 }),
    ).rejects.toThrow();
  });

  it("refuses two active items with the same name, ignoring case", async () => {
    const first = await seedItem("Oat milk");
    await expect(db.insert(inventoryItems).values({ name: "oat MILK", unit: "ml" })).rejects.toThrow();
    await db.update(inventoryItems).set({ isArchived: true }).where(eq(inventoryItems.id, first.id));
    await expect(db.insert(inventoryItems).values({ name: "oat MILK", unit: "ml" })).resolves.toBeDefined();
  });

  it("refuses a recipe row with a zero amount", async () => {
    const item = await seedItem();
    const [category] = await db.insert(categories).values({ name: "Coffee", slug: "coffee" }).returning();
    const [product] = await db
      .insert(products)
      .values({ categoryId: category.id, name: "Latte", slug: "latte", priceCents: 100 })
      .returning();
    await expect(
      db.insert(productIngredients).values({ productId: product.id, itemId: item.id, qtyPerUnit: 0 }),
    ).rejects.toThrow();
  });

  it("refuses a stock movement with a zero change", async () => {
    const item = await seedItem();
    await expect(
      db.insert(stockMovements).values({ itemId: item.id, delta: 0, reason: "adjust", qtyAfter: 0 }),
    ).rejects.toThrow();
  });
});
