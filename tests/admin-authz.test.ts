import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateTag } from "next/cache";
import type { Db } from "@/lib/db";
import { createTestDb } from "./helpers/db";

/**
 * Every M2 admin action must refuse guests and non-management staff on the server, whatever the UI shows.
 * The real requireRole runs against an in-memory database; only the session cookie is faked.
 */

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
const dbRef = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => session.current), signIn: vi.fn(), signOut: vi.fn(), handlers: {} }));
vi.mock("@/lib/db", async (importOriginal) => ({ ...(await importOriginal<object>()), getDb: () => dbRef.current }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<object>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

const { createCategoryAction, updateCategoryAction, deleteCategoryAction } = await import("@/app/(site)/admin/categories/actions");
const { saveProductAction, toggleAvailabilityAction, archiveProductAction } = await import("@/app/(site)/admin/products/actions");
const { requestImageUpload } = await import("@/app/(site)/admin/products/upload-action");
const { createItemAction, updateItemAction, recordMovementAction, archiveItemAction } = await import("@/app/(site)/admin/inventory/actions");
const { createItem, getItem, listItems } = await import("@/lib/services/inventory");
const { itemInputSchema } = await import("@/lib/validation/inventory");
const { createUser } = await import("@/lib/services/users");
const { createCategory, createProduct, listCategories, listMenu } = await import("@/lib/services/catalog");
const { productInputSchema } = await import("@/lib/validation/catalog");

let db: Db;
let close: () => Promise<void>;
let ids: { cashier: string; manager: string; category: string; product: string; item: string };

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  dbRef.current = db;
  const cashier = await createUser(db, { email: "c@t.test", password: "brew12345", fullName: "Cash", role: "cashier" });
  const manager = await createUser(db, { email: "m@t.test", password: "brew12345", fullName: "Man", role: "manager" });
  const category = await createCategory(db, { name: "Coffee", sortOrder: 0 });
  const product = await createProduct(
    db,
    productInputSchema.parse({ categoryId: category.id, name: "Americano", description: "", price: "120", isAvailable: true, imageKey: null, optionGroups: [] }),
  );
  const item = await createItem(db, itemInputSchema.parse({ name: "Fresh milk", unit: "ml", lowStockThreshold: "500", openingQty: "2000" }), null);
  ids = { cashier: cashier.id, manager: manager.id, category: category.id, product: product.id, item: item.id };
  vi.mocked(updateTag).mockClear();
});
afterEach(async () => {
  session.current = null;
  await close();
});

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

async function attemptEverything() {
  const results = [
    await createCategoryAction({ attempt: 0 }, form({ name: "Seasonal", sortOrder: "1" })),
    await updateCategoryAction({ attempt: 0 }, form({ id: ids.category, name: "Hacked", sortOrder: "0" })),
    await deleteCategoryAction(ids.category),
    await saveProductAction(
      { attempt: 0 },
      form({ categoryId: ids.category, name: "Free Coffee", description: "", price: "1", isAvailable: "on", imageKey: "", optionGroups: "[]" }),
    ),
    await toggleAvailabilityAction(ids.product, false),
    await archiveProductAction(ids.product),
    await requestImageUpload({ contentType: "image/png", size: 1000 }),
    await createItemAction({ attempt: 0 }, form({ name: "Sugar", unit: "g", lowStockThreshold: "100", openingQty: "100" })),
    await updateItemAction({ attempt: 0 }, form({ id: ids.item, name: "Hacked", lowStockThreshold: "0" })),
    await recordMovementAction(ids.item, { kind: "waste", amount: "500", note: "" }),
    await archiveItemAction(ids.item),
  ];
  return results;
}

async function expectUntouched() {
  expect((await listCategories(db)).map((c) => c.name)).toEqual(["Coffee"]);
  const menu = await listMenu(db);
  expect(menu[0].products.map((p) => [p.name, p.isAvailable])).toEqual([["Americano", true]]);
  const item = await getItem(db, ids.item);
  expect(item).toMatchObject({ name: "Fresh milk", qtyOnHand: 2000, lowStockThreshold: 500, isArchived: false });
  expect(updateTag).not.toHaveBeenCalled();
}

describe("admin actions authorization", () => {
  it("refuse guests", async () => {
    session.current = null;
    const results = await attemptEverything();
    for (const r of results) {
      expect(r).not.toHaveProperty("ok", true);
      expect(JSON.stringify(r)).toContain("Please log in first.");
    }
    await expectUntouched();
  });

  it("refuse staff without a management role", async () => {
    session.current = { user: { id: ids.cashier } };
    const results = await attemptEverything();
    for (const r of results) {
      expect(r).not.toHaveProperty("ok", true);
      expect(JSON.stringify(r)).toContain("You don't have permission to do that.");
    }
    await expectUntouched();
  });

  it("let a manager change availability", async () => {
    session.current = { user: { id: ids.manager } };
    expect(await toggleAvailabilityAction(ids.product, false)).toEqual({ ok: true });
    expect((await listMenu(db))[0].products[0].isAvailable).toBe(false);
  });

  it("lets a manager record a restock and refreshes the menu cache", async () => {
    session.current = { user: { id: ids.manager } };
    expect(await recordMovementAction(ids.item, { kind: "restock", amount: "500", note: "" })).toEqual({ ok: true, qtyAfter: 2500 });
    expect(updateTag).toHaveBeenCalledWith("menu");
  });

  it("creates an item with a blank opening amount at 0", async () => {
    session.current = { user: { id: ids.manager } };
    await expect(
      createItemAction({ attempt: 0 }, form({ name: "Sugar", unit: "g", lowStockThreshold: "100", openingQty: "" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    const sugar = (await listItems(db)).find((i) => i.name === "Sugar");
    expect(sugar?.qtyOnHand).toBe(0);
  });

  it("maps over-waste to the amount field and leaves stock alone", async () => {
    session.current = { user: { id: ids.manager } };
    expect(await recordMovementAction(ids.item, { kind: "waste", amount: "3,000", note: "" })).toEqual({
      ok: false,
      message: "Only 2,000 ml on hand.",
      field: "amount",
    });
    expect((await getItem(db, ids.item))?.qtyOnHand).toBe(2000);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("reports recipe problems from the product form", async () => {
    session.current = { user: { id: ids.manager } };
    const state = await saveProductAction(
      { attempt: 0 },
      form({
        categoryId: ids.category,
        name: "Latte",
        description: "",
        price: "150",
        isAvailable: "on",
        imageKey: "",
        optionGroups: "[]",
        recipe: JSON.stringify([{ itemId: ids.item, qtyPerUnit: "1.5" }]),
      }),
    );
    expect(state.recipeErrors).toEqual(["Use a whole number, like 500."]);
  });
});
