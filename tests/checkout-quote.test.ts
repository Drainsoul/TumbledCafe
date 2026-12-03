import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import type { StoreSettings } from "@/lib/db/schema";
import { lineKey } from "@/lib/bag/bag";
import { archiveProduct, createCategory, createProduct, getProductsForPricing, updateProduct } from "@/lib/services/catalog";
import { quoteOrder } from "@/lib/services/checkout";
import { createItem } from "@/lib/services/inventory";
import { getStoreSettings } from "@/lib/services/store";
import { productInputSchema, type ProductFormValues } from "@/lib/validation/catalog";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let settings: StoreSettings;
let latte: { id: string; size16: string; oat: string; fresh: string };
let ensaymada: string;
let categoryId: string;

const latteForm = (over: Partial<ProductFormValues> = {}) =>
  productInputSchema.parse({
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
    ...over,
  });

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  settings = await getStoreSettings(db);
  categoryId = (await createCategory(db, { name: "Coffee", sortOrder: 0 })).id;
  const created = await createProduct(db, latteForm());
  const groups = (await getProductsForPricing(db, [created.id])).get(created.id)!.optionGroups;
  const option = (name: string) => groups.flatMap((g) => g.options).find((o) => o.name === name)!.id;
  latte = { id: created.id, size16: option("16 oz"), oat: option("Oat milk"), fresh: option("Fresh milk") };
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

describe("quoteOrder", () => {
  it("prices lines from the database and adds the delivery fee", async () => {
    const quote = await quoteOrder(
      db,
      [
        { productId: latte.id, optionIds: [latte.size16, latte.oat], quantity: 2 },
        { productId: ensaymada, optionIds: [], quantity: 1 },
      ],
      "delivery",
      settings,
    );
    expect(quote.problems).toEqual([]);
    expect(quote.subtotalCents).toBe(2 * 21000 + 9500);
    expect(quote.deliveryFeeCents).toBe(4900);
    expect(quote.totalCents).toBe(56400);
    expect(quote.lines[0]).toMatchObject({
      lineKey: lineKey(latte.id, [latte.size16, latte.oat]),
      productName: "Spanish Latte",
      optionSummary: "16 oz, Oat milk",
      options: [
        { name: "16 oz", priceDeltaCents: 2000 },
        { name: "Oat milk", priceDeltaCents: 3000 },
      ],
      unitPriceCents: 21000,
      lineTotalCents: 42000,
    });
  });

  it("charges no delivery fee for pickup", async () => {
    const quote = await quoteOrder(db, [{ productId: ensaymada, optionIds: [], quantity: 1 }], "scheduled_pickup", settings);
    expect(quote.deliveryFeeCents).toBe(0);
    expect(quote.totalCents).toBe(9500);
  });

  it("flags a line whose options changed since it was added, and leaves it out of the total", async () => {
    const staleOptions = [latte.size16, latte.fresh];
    await updateProduct(db, latte.id, latteForm());
    const quote = await quoteOrder(
      db,
      [
        { productId: latte.id, optionIds: staleOptions, quantity: 1 },
        { productId: ensaymada, optionIds: [], quantity: 1 },
      ],
      "scheduled_pickup",
      settings,
    );
    expect(quote.problems).toEqual([
      { lineKey: lineKey(latte.id, staleOptions), productSlug: "spanish-latte", message: "One of the chosen options isn't available for this item any more." },
    ]);
    expect(quote.lines.map((l) => l.productName)).toEqual(["Ube Ensaymada"]);
    expect(quote.totalCents).toBe(9500);
  });

  it("flags archived and unknown products as no longer on the menu", async () => {
    await archiveProduct(db, ensaymada);
    const ghost = crypto.randomUUID();
    const quote = await quoteOrder(
      db,
      [
        { productId: ensaymada, optionIds: [], quantity: 1 },
        { productId: ghost, optionIds: [], quantity: 1 },
      ],
      "scheduled_pickup",
      settings,
    );
    expect(quote.problems.map((p) => p.message)).toEqual(["Ube Ensaymada is no longer on the menu.", "This item is no longer on the menu."]);
    expect(quote.totalCents).toBe(0);
  });

  it("flags a sold-out product", async () => {
    const butter = await createItem(db, { name: "Butter", unit: "g", lowStockThreshold: 0, openingQty: 0 }, null);
    const croissant = await createProduct(
      db,
      productInputSchema.parse({
        categoryId,
        name: "Croissant",
        description: "",
        price: "135",
        isAvailable: true,
        imageKey: null,
        optionGroups: [],
        recipe: [{ itemId: butter.id, qtyPerUnit: "20" }],
      }),
    );
    const quote = await quoteOrder(db, [{ productId: croissant.id, optionIds: [], quantity: 1 }], "scheduled_pickup", settings);
    expect(quote.problems).toEqual([{ lineKey: lineKey(croissant.id, []), productSlug: "croissant", message: "Croissant is sold out right now." }]);
  });

  it("flags a line asking for more than the stock can make, keyed to that line", async () => {
    const dough = await createItem(db, { name: "Dough", unit: "pc", lowStockThreshold: 0, openingQty: 2 }, null);
    const bun = await createProduct(
      db,
      productInputSchema.parse({
        categoryId,
        name: "Pan de Sal",
        description: "",
        price: "20",
        isAvailable: true,
        imageKey: null,
        optionGroups: [],
        recipe: [{ itemId: dough.id, qtyPerUnit: "1" }],
      }),
    );
    const quote = await quoteOrder(db, [{ productId: bun.id, optionIds: [], quantity: 3 }], "scheduled_pickup", settings);
    expect(quote.problems).toEqual([
      { lineKey: lineKey(bun.id, []), productSlug: "pan-de-sal", message: "Only 2 Pan de Sal left. Lower the quantity." },
    ]);
    expect(quote.totalCents).toBe(0);
  });

  it("shares an ingredient across lines and flags the line that runs it out", async () => {
    const milk = await createItem(db, { name: "Milk", unit: "ml", lowStockThreshold: 0, openingQty: 500 }, null);
    const make = (name: string, perUnit: string) =>
      createProduct(
        db,
        productInputSchema.parse({
          categoryId,
          name,
          description: "",
          price: "100",
          isAvailable: true,
          imageKey: null,
          optionGroups: [],
          recipe: [{ itemId: milk.id, qtyPerUnit: perUnit }],
        }),
      );
    const flat = await make("Flat White", "180");
    const cortado = await make("Cortado", "150");
    const quote = await quoteOrder(
      db,
      [
        { productId: flat.id, optionIds: [], quantity: 2 },
        { productId: cortado.id, optionIds: [], quantity: 1 },
      ],
      "scheduled_pickup",
      settings,
    );
    expect(quote.problems).toEqual([{ lineKey: lineKey(cortado.id, []), productSlug: "cortado", message: "Cortado is sold out right now." }]);
    expect(quote.lines.map((l) => l.productName)).toEqual(["Flat White"]);
  });

  it("merges the same product and options sent twice", async () => {
    const quote = await quoteOrder(
      db,
      [
        { productId: ensaymada, optionIds: [], quantity: 2 },
        { productId: ensaymada, optionIds: [], quantity: 3 },
      ],
      "scheduled_pickup",
      settings,
    );
    expect(quote.lines).toHaveLength(1);
    expect(quote.lines[0]).toMatchObject({ quantity: 5, lineTotalCents: 47500 });
  });
});
