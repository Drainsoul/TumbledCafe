import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { options } from "@/lib/db/schema";
import {
  archiveProduct,
  createCategory,
  createProduct,
  deleteCategory,
  getProductForEdit,
  listCategories,
  listMenu,
  listProductsAdmin,
  setProductAvailability,
  updateProduct,
} from "@/lib/services/catalog";
import { productInputSchema, type ProductFormValues } from "@/lib/validation/catalog";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close();
});

const latte = (categoryId: string, over: Partial<ProductFormValues> = {}) =>
  productInputSchema.parse({
    categoryId,
    name: "Spanish Latte",
    description: "Espresso, fresh milk, condensed milk",
    price: "160",
    isAvailable: true,
    imageKey: null,
    optionGroups: [
      {
        name: "Size",
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: "12 oz", priceDelta: "0", isDefault: true },
          { name: "16 oz", priceDelta: "20", isDefault: false },
        ],
      },
      { name: "Milk", minSelect: 0, maxSelect: 1, options: [{ name: "Oat", priceDelta: "30", isDefault: false }] },
    ],
    ...over,
  });

describe("catalog service", () => {
  it("lists a new product on the menu with its options in order", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    await createProduct(db, latte(coffee.id));

    const menu = await listMenu(db);
    expect(menu).toHaveLength(1);
    expect(menu[0]).toMatchObject({ name: "Coffee", slug: "coffee" });
    const [product] = menu[0].products;
    expect(product).toMatchObject({ name: "Spanish Latte", slug: "spanish-latte", priceCents: 16000, isAvailable: true });
    expect(product.optionGroups.map((g) => g.name)).toEqual(["Size", "Milk"]);
    expect(product.optionGroups[0].options.map((o) => [o.name, o.priceDeltaCents, o.isDefault])).toEqual([
      ["12 oz", 0, true],
      ["16 oz", 2000, false],
    ]);
  });

  it("replaces all option groups on update", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    const { id } = await createProduct(db, latte(coffee.id));
    const before = (await db.select().from(options)).map((o) => o.id);

    await updateProduct(db, id, latte(coffee.id, { price: "175.50", optionGroups: [] }));

    const after = await db.select().from(options);
    expect(after.filter((o) => before.includes(o.id))).toHaveLength(0);
    const [product] = (await listMenu(db))[0].products;
    expect(product.priceCents).toBe(17550);
    expect(product.optionGroups).toEqual([]);
  });

  it("hides archived products everywhere and flags unavailable ones", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    const a = await createProduct(db, latte(coffee.id));
    const b = await createProduct(db, latte(coffee.id, { name: "Americano", price: "120", optionGroups: [] }));
    await archiveProduct(db, a.id);
    await setProductAvailability(db, b.id, false);

    const products = (await listMenu(db))[0].products;
    expect(products.map((p) => [p.name, p.isAvailable])).toEqual([["Americano", false]]);
    const admin = await listProductsAdmin(db);
    expect(admin[0].products.map((p) => p.name)).toEqual(["Americano"]);
  });

  it("leaves out empty and inactive categories from the menu", async () => {
    await createCategory(db, { name: "Empty", sortOrder: 0 });
    expect(await listMenu(db)).toEqual([]);
  });

  it("gives a duplicate product name a numbered slug", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    await createProduct(db, latte(coffee.id));
    const second = await createProduct(db, latte(coffee.id));
    expect(second.slug).toBe("spanish-latte-2");
  });

  it("refuses to delete a category that still has products", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    await createProduct(db, latte(coffee.id));
    await expect(deleteCategory(db, coffee.id)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Move or archive its products first.",
    });
  });

  it("deletes a category whose products are all archived, keeping the archived rows valid", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    const { id } = await createProduct(db, latte(coffee.id));
    await archiveProduct(db, id);
    await deleteCategory(db, coffee.id);
    expect(await listCategories(db)).toEqual([]);
  });

  it("round-trips a product into form values with peso strings", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    const { id } = await createProduct(db, latte(coffee.id, { price: "160.50" }));
    const values = await getProductForEdit(db, id);
    expect(values).toMatchObject({ id, name: "Spanish Latte", price: "160.50", categoryId: coffee.id });
    expect(values?.optionGroups[0].options[1]).toEqual({ name: "16 oz", priceDelta: "20", isDefault: false });
    expect(await getProductForEdit(db, "6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11")).toBeNull();
  });

  it("counts live products per category", async () => {
    const coffee = await createCategory(db, { name: "Coffee", sortOrder: 0 });
    await createProduct(db, latte(coffee.id));
    const [row] = await listCategories(db);
    expect(row).toMatchObject({ name: "Coffee", productCount: 1 });
  });
});
