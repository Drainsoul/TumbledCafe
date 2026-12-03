import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { archiveProduct, createCategory, createProduct, deleteCategory, getProductsForPricing } from "@/lib/services/catalog";
import { createItem } from "@/lib/services/inventory";
import { productInputSchema, type ProductFormValues } from "@/lib/validation/catalog";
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

const product = (name: string, over: Partial<ProductFormValues> = {}) =>
  createProduct(
    db,
    productInputSchema.parse({ categoryId, name, description: "", price: "160", isAvailable: true, imageKey: null, optionGroups: [], ...over }),
  );

describe("getProductsForPricing", () => {
  it("returns price, slug and option groups in their sort order", async () => {
    const latte = await product("Spanish Latte", {
      optionGroups: [
        { name: "Size", minSelect: 1, maxSelect: 1, options: [{ name: "12 oz", priceDelta: "0", isDefault: true }, { name: "16 oz", priceDelta: "20", isDefault: false }] },
        { name: "Milk", minSelect: 0, maxSelect: 1, options: [{ name: "Oat", priceDelta: "30", isDefault: false }] },
      ],
    });
    const found = (await getProductsForPricing(db, [latte.id])).get(latte.id);
    expect(found).toMatchObject({ name: "Spanish Latte", slug: "spanish-latte", priceCents: 16000, isArchived: false, isOrderable: true });
    expect(found?.optionGroups.map((g) => g.name)).toEqual(["Size", "Milk"]);
    expect(found?.optionGroups[0].options.map((o) => [o.name, o.priceDeltaCents])).toEqual([["12 oz", 0], ["16 oz", 2000]]);
  });

  it("marks archived, switched-off and out-of-stock products as not orderable", async () => {
    const archived = await product("Old Brew");
    await archiveProduct(db, archived.id);
    const off = await product("Off Menu", { isAvailable: false });
    const milk = await createItem(db, { name: "Milk", unit: "ml", lowStockThreshold: 0, openingQty: 0 }, null);
    const latte = await product("Latte", { recipe: [{ itemId: milk.id, qtyPerUnit: "180" }] });
    const map = await getProductsForPricing(db, [archived.id, off.id, latte.id]);
    expect(map.get(archived.id)).toMatchObject({ isArchived: true, isOrderable: false });
    expect(map.get(off.id)?.isOrderable).toBe(false);
    expect(map.get(latte.id)?.isOrderable).toBe(false);
  });

  it("marks products in a deleted category as not orderable", async () => {
    const tea = await createCategory(db, { name: "Tea", sortOrder: 1 });
    const matcha = await createProduct(
      db,
      productInputSchema.parse({ categoryId: tea.id, name: "Matcha", description: "", price: "170", isAvailable: true, imageKey: null, optionGroups: [] }),
    );
    await archiveProduct(db, matcha.id);
    await deleteCategory(db, tea.id);
    expect((await getProductsForPricing(db, [matcha.id])).get(matcha.id)?.isOrderable).toBe(false);
  });

  it("leaves unknown ids out and skips the query for none", async () => {
    expect((await getProductsForPricing(db, [crypto.randomUUID()])).size).toBe(0);
    expect((await getProductsForPricing(db, [])).size).toBe(0);
  });
});
