import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import {
  createCategory,
  createProduct,
  getProductForEdit,
  listMenu,
  listProductsAdmin,
  setProductAvailability,
  updateProduct,
} from "@/lib/services/catalog";
import { archiveItem, createItem, recordMovement } from "@/lib/services/inventory";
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

const form = (name: string, over: Partial<ProductFormValues> = {}) =>
  productInputSchema.parse({
    categoryId,
    name,
    description: "",
    price: "100",
    isAvailable: true,
    imageKey: null,
    optionGroups: [],
    ...over,
  });

const item = (name: string, openingQty: number, unit: "g" | "ml" | "pc" = "ml") =>
  createItem(db, { name, unit, lowStockThreshold: 0, openingQty }, null);

const line = (itemId: string, qtyPerUnit: string) => ({ itemId, qtyPerUnit });

const menuProduct = async (name: string) =>
  (await listMenu(db)).flatMap((c) => c.products).find((p) => p.name === name)!;

describe("product recipes", () => {
  it("round-trips, replaces, keeps when omitted and clears with []", async () => {
    const milk = await item("Milk", 1000);
    const beans = await item("Beans", 1000, "g");
    const { id } = await createProduct(db, form("Latte", { recipe: [line(milk.id, "180"), line(beans.id, "18")] }));

    expect((await getProductForEdit(db, id))!.recipe).toEqual([line(beans.id, "18"), line(milk.id, "180")]);

    await updateProduct(db, id, form("Latte", { recipe: [line(milk.id, "200")] }));
    expect((await getProductForEdit(db, id))!.recipe).toEqual([line(milk.id, "200")]);

    await updateProduct(db, id, form("Latte"));
    expect((await getProductForEdit(db, id))!.recipe).toEqual([line(milk.id, "200")]);

    await updateProduct(db, id, form("Latte", { recipe: [] }));
    expect((await getProductForEdit(db, id))!.recipe).toEqual([]);
  });

  it("refuses a recipe that names an archived item and saves nothing", async () => {
    const milk = await item("Milk", 1000);
    await archiveItem(db, milk.id);
    await expect(createProduct(db, form("Latte", { recipe: [line(milk.id, "180")] }))).rejects.toMatchObject({
      code: "INVALID_INPUT",
      message: "One of the recipe items no longer exists.",
    });
    expect(await listMenu(db)).toEqual([]);
  });

  it("refuses a recipe that names a missing item", async () => {
    await expect(
      createProduct(db, form("Latte", { recipe: [line("00000000-0000-4000-8000-000000000000", "5")] })),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("stock-based availability", () => {
  it("combines the manual switch with ingredient stock", async () => {
    const milk = await item("Milk", 1000);
    const beans = await item("Beans", 10, "g");
    await createProduct(db, form("Plenty", { recipe: [line(milk.id, "100")] }));
    const short = await createProduct(db, form("Short", { recipe: [line(milk.id, "100"), line(beans.id, "18")] }));
    const off = await createProduct(db, form("Off", { recipe: [line(milk.id, "100")] }));
    await setProductAvailability(db, off.id, false);
    await createProduct(db, form("Untracked"));

    expect((await menuProduct("Plenty")).isAvailable).toBe(true);
    expect((await menuProduct("Short")).isAvailable).toBe(false);
    expect((await menuProduct("Off")).isAvailable).toBe(false);
    expect((await menuProduct("Untracked")).isAvailable).toBe(true);

    await recordMovement(db, beans.id, { kind: "restock", amount: 100, note: null }, null);
    expect((await menuProduct("Short")).isAvailable).toBe(true);
    expect((await menuProduct("Off")).isAvailable).toBe(false);
    expect(short.id).toBeTruthy();
  });

  it("an untracked product stays available with an empty storeroom", async () => {
    await item("Milk", 0);
    await createProduct(db, form("Untracked"));
    expect((await menuProduct("Untracked")).isAvailable).toBe(true);
  });

  it("admin rows carry stock details", async () => {
    const beans = await item("Beans", 10, "g");
    await createProduct(db, form("Short", { recipe: [line(beans.id, "18")] }));
    await createProduct(db, form("Untracked"));
    const rows = (await listProductsAdmin(db)).flatMap((g) => g.products);
    expect(rows.find((r) => r.name === "Short")!.stock).toEqual({ makeable: 0, shortItems: ["Beans"] });
    expect(rows.find((r) => r.name === "Untracked")!.stock).toEqual({ makeable: null, shortItems: [] });
  });
});
