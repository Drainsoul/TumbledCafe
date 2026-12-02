import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { categories, optionGroups, options, products } from "@/lib/db/schema";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close();
});

async function seedProduct() {
  const [category] = await db.insert(categories).values({ name: "Coffee", slug: "coffee" }).returning();
  const [product] = await db
    .insert(products)
    .values({ categoryId: category.id, name: "Spanish Latte", slug: "spanish-latte", priceCents: 16000 })
    .returning();
  return { category, product };
}

describe("catalog constraints", () => {
  it("refuses a negative product price", async () => {
    const { category } = await seedProduct();
    await expect(
      db.insert(products).values({ categoryId: category.id, name: "Bad", slug: "bad", priceCents: -1 }),
    ).rejects.toThrow();
  });

  it("refuses an option group whose minimum exceeds its maximum", async () => {
    const { product } = await seedProduct();
    await expect(
      db.insert(optionGroups).values({ productId: product.id, name: "Size", minSelect: 2, maxSelect: 1 }),
    ).rejects.toThrow();
  });

  it("refuses a negative option price", async () => {
    const { product } = await seedProduct();
    const [group] = await db.insert(optionGroups).values({ productId: product.id, name: "Milk" }).returning();
    await expect(db.insert(options).values({ groupId: group.id, name: "Oat", priceDeltaCents: -100 })).rejects.toThrow();
  });

  it("refuses a duplicate product slug", async () => {
    const { category } = await seedProduct();
    await expect(
      db.insert(products).values({ categoryId: category.id, name: "Spanish Latte", slug: "spanish-latte", priceCents: 1 }),
    ).rejects.toThrow();
  });

  it("removes option groups and options with their product", async () => {
    const { product } = await seedProduct();
    const [group] = await db.insert(optionGroups).values({ productId: product.id, name: "Milk" }).returning();
    await db.insert(options).values({ groupId: group.id, name: "Oat", priceDeltaCents: 3000 });
    await db.delete(products);
    expect(await db.select().from(options)).toHaveLength(0);
  });
});
