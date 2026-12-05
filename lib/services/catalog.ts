import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import {
  categories,
  inventoryItems,
  optionGroups,
  options,
  orderItems,
  orders,
  productIngredients,
  products,
  type Category,
} from "@/lib/db/schema";
import type { MenuOptionGroup } from "@/lib/catalog/pricing";
import { SAMPLE_PRODUCT_PHOTOS } from "@/lib/catalog/sample-menu";
import { slugify, uniqueSlug } from "@/lib/catalog/slug";
import { isInStock, productStock, type ProductStock } from "@/lib/inventory/stock";
import { centsToPesoInput } from "@/lib/money";
import type { CategoryInput, ProductFormValues, ProductInput } from "@/lib/validation/catalog";
import { ServiceError } from "./errors";
import { setProductRecipe } from "./inventory";

export type MenuProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  imageKey: string | null;
  isAvailable: boolean;
  isPopular: boolean;
  optionGroups: MenuOptionGroup[];
};

export type MenuCategory = { id: string; name: string; slug: string; products: MenuProduct[] };

export type AdminProductRow = {
  id: string;
  name: string;
  priceCents: number;
  imageKey: string | null;
  isAvailable: boolean;
  stock: ProductStock;
};

// --- Categories ---------------------------------------------------------------------------------

export async function createCategory(db: Db, input: CategoryInput): Promise<Category> {
  const slug = await uniqueSlug(slugify(input.name), async (s) =>
    Boolean((await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, s)).limit(1)).length),
  );
  const [row] = await db.insert(categories).values({ name: input.name, sortOrder: input.sortOrder, slug }).returning();
  return row;
}

export async function updateCategory(db: Db, id: string, input: CategoryInput): Promise<Category> {
  const [row] = await db
    .update(categories)
    .set({ name: input.name, sortOrder: input.sortOrder })
    .where(and(eq(categories.id, id), eq(categories.isActive, true)))
    .returning();
  if (!row) throw new ServiceError("NOT_FOUND", "That category no longer exists.");
  return row;
}

/** Soft-deletes the category. Refused while it still has products that aren't archived. */
export async function deleteCategory(db: Db, id: string): Promise<void> {
  const [{ live }] = await db
    .select({ live: count() })
    .from(products)
    .where(and(eq(products.categoryId, id), eq(products.isArchived, false)));
  if (live > 0) throw new ServiceError("CONFLICT", "Move or archive its products first.");
  await db.update(categories).set({ isActive: false }).where(eq(categories.id, id));
}

export async function listCategories(db: Db): Promise<(Category & { productCount: number })[]> {
  const rows = await db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.name));
  const counts = await db
    .select({ categoryId: products.categoryId, n: count() })
    .from(products)
    .where(eq(products.isArchived, false))
    .groupBy(products.categoryId);
  const byCategory = new Map(counts.map((c) => [c.categoryId, c.n]));
  return rows.map((row) => ({ ...row, productCount: byCategory.get(row.id) ?? 0 }));
}

// --- Products -----------------------------------------------------------------------------------

async function productSlugTaken(db: Db | DbTx, slug: string, exceptId?: string) {
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).limit(1);
  return rows.length > 0 && rows[0].id !== exceptId;
}

async function writeOptionGroups(tx: DbTx, productId: string, groups: ProductInput["optionGroups"]) {
  await tx.delete(optionGroups).where(eq(optionGroups.productId, productId));
  for (const [groupIndex, group] of groups.entries()) {
    const [row] = await tx
      .insert(optionGroups)
      .values({ productId, name: group.name, minSelect: group.minSelect, maxSelect: group.maxSelect, sortOrder: groupIndex })
      .returning({ id: optionGroups.id });
    await tx.insert(options).values(
      group.options.map((option, optionIndex) => ({
        groupId: row.id,
        name: option.name,
        priceDeltaCents: option.priceDeltaCents,
        isDefault: option.isDefault,
        sortOrder: optionIndex,
      })),
    );
  }
}

async function assertActiveCategory(db: Db | DbTx, categoryId: string) {
  const rows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.isActive, true)))
    .limit(1);
  if (!rows.length) throw new ServiceError("INVALID_INPUT", "Choose a category that still exists.");
}

export async function createProduct(db: Db, input: ProductInput): Promise<{ id: string; slug: string }> {
  return db.transaction(async (tx) => {
    await assertActiveCategory(tx, input.categoryId);
    const slug = await uniqueSlug(slugify(input.name), (s) => productSlugTaken(tx, s));
    const [row] = await tx
      .insert(products)
      .values({
        categoryId: input.categoryId,
        name: input.name,
        slug,
        description: input.description,
        priceCents: input.priceCents,
        imageKey: input.imageKey,
        isAvailable: input.isAvailable,
      })
      .returning({ id: products.id, slug: products.slug });
    await writeOptionGroups(tx, row.id, input.optionGroups);
    if (input.recipe !== undefined) await setProductRecipe(tx, row.id, input.recipe);
    return row;
  });
}

export async function updateProduct(db: Db, id: string, input: ProductInput): Promise<{ id: string; slug: string }> {
  return db.transaction(async (tx) => {
    await assertActiveCategory(tx, input.categoryId);
    const [row] = await tx
      .update(products)
      .set({
        categoryId: input.categoryId,
        name: input.name,
        description: input.description,
        priceCents: input.priceCents,
        imageKey: input.imageKey,
        isAvailable: input.isAvailable,
      })
      .where(and(eq(products.id, id), eq(products.isArchived, false)))
      .returning({ id: products.id, slug: products.slug });
    if (!row) throw new ServiceError("NOT_FOUND", "That product no longer exists.");
    await writeOptionGroups(tx, id, input.optionGroups);
    if (input.recipe !== undefined) await setProductRecipe(tx, id, input.recipe);
    return row;
  });
}

export async function setProductAvailability(db: Db, id: string, isAvailable: boolean): Promise<void> {
  const rows = await db
    .update(products)
    .set({ isAvailable })
    .where(and(eq(products.id, id), eq(products.isArchived, false)))
    .returning({ id: products.id });
  if (!rows.length) throw new ServiceError("NOT_FOUND", "That product no longer exists.");
}

export async function archiveProduct(db: Db, id: string): Promise<void> {
  await db.update(products).set({ isArchived: true, isAvailable: false }).where(eq(products.id, id));
}

/** Stock for many products in one query. Products without a recipe get `{ makeable: null }`. */
async function loadStock(db: Db | DbTx, productIds: string[]): Promise<Map<string, ProductStock>> {
  const result = new Map<string, ProductStock>();
  if (!productIds.length) return result;
  const lines = await db
    .select({
      productId: productIngredients.productId,
      name: inventoryItems.name,
      qtyPerUnit: productIngredients.qtyPerUnit,
      qtyOnHand: inventoryItems.qtyOnHand,
    })
    .from(productIngredients)
    .innerJoin(inventoryItems, eq(inventoryItems.id, productIngredients.itemId))
    .where(inArray(productIngredients.productId, productIds))
    .orderBy(asc(inventoryItems.name));
  const byProduct = new Map<string, typeof lines>();
  for (const line of lines) byProduct.set(line.productId, [...(byProduct.get(line.productId) ?? []), line]);
  for (const id of productIds) result.set(id, productStock(byProduct.get(id) ?? []));
  return result;
}

async function loadOptionGroups(db: Db | DbTx, productIds: string[]): Promise<Map<string, MenuOptionGroup[]>> {
  const result = new Map<string, MenuOptionGroup[]>();
  if (!productIds.length) return result;
  const groups = await db
    .select()
    .from(optionGroups)
    .where(inArray(optionGroups.productId, productIds))
    .orderBy(asc(optionGroups.sortOrder));
  const opts = groups.length
    ? await db
        .select()
        .from(options)
        .where(inArray(options.groupId, groups.map((g) => g.id)))
        .orderBy(asc(options.sortOrder))
    : [];
  for (const group of groups) {
    const list = result.get(group.productId) ?? [];
    list.push({
      id: group.id,
      name: group.name,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      options: opts
        .filter((o) => o.groupId === group.id)
        .map((o) => ({ id: o.id, name: o.name, priceDeltaCents: o.priceDeltaCents, isDefault: o.isDefault })),
    });
    result.set(group.productId, list);
  }
  return result;
}

export type PricingProduct = {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  isArchived: boolean;
  /** On the menu, switched on, in an active category and every recipe ingredient covers one unit. */
  isOrderable: boolean;
  optionGroups: MenuOptionGroup[];
  /** Recipe lines with what's on hand now; empty when stock isn't tracked for this product. */
  ingredients: { itemId: string; qtyPerUnit: number; qtyOnHand: number }[];
};

/** What checkout needs to price lines: current prices, options and whether each product can be ordered now. */
export async function getProductsForPricing(db: Db | DbTx, productIds: string[]): Promise<Map<string, PricingProduct>> {
  const result = new Map<string, PricingProduct>();
  const ids = [...new Set(productIds)];
  if (!ids.length) return result;
  const rows = await db
    .select({ product: products, categoryActive: categories.isActive })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(inArray(products.id, ids));
  if (!rows.length) return result;
  const found = rows.map((r) => r.product.id);
  const [stock, groups, ingredientRows] = await Promise.all([
    loadStock(db, found),
    loadOptionGroups(db, found),
    db
      .select({
        productId: productIngredients.productId,
        itemId: productIngredients.itemId,
        qtyPerUnit: productIngredients.qtyPerUnit,
        qtyOnHand: inventoryItems.qtyOnHand,
      })
      .from(productIngredients)
      .innerJoin(inventoryItems, eq(inventoryItems.id, productIngredients.itemId))
      .where(inArray(productIngredients.productId, found)),
  ]);
  for (const { product: p, categoryActive } of rows) {
    result.set(p.id, {
      id: p.id,
      slug: p.slug,
      name: p.name,
      priceCents: p.priceCents,
      isArchived: p.isArchived,
      isOrderable: !p.isArchived && categoryActive && p.isAvailable && isInStock(stock.get(p.id) ?? { makeable: null, shortItems: [] }),
      optionGroups: groups.get(p.id) ?? [],
      ingredients: ingredientRows
        .filter((r) => r.productId === p.id)
        .map(({ itemId, qtyPerUnit, qtyOnHand }) => ({ itemId, qtyPerUnit, qtyOnHand })),
    });
  }
  return result;
}

export async function getProductForEdit(db: Db, id: string): Promise<(ProductFormValues & { id: string; slug: string }) | null> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.isArchived, false)))
    .limit(1);
  if (!row) return null;
  const groups = (await loadOptionGroups(db, [id])).get(id) ?? [];
  const recipe = await db
    .select({ itemId: productIngredients.itemId, qtyPerUnit: productIngredients.qtyPerUnit })
    .from(productIngredients)
    .innerJoin(inventoryItems, eq(inventoryItems.id, productIngredients.itemId))
    .where(eq(productIngredients.productId, id))
    .orderBy(asc(inventoryItems.name));
  return {
    id: row.id,
    slug: row.slug,
    categoryId: row.categoryId,
    name: row.name,
    description: row.description,
    price: centsToPesoInput(row.priceCents),
    isAvailable: row.isAvailable,
    imageKey: row.imageKey,
    recipe: recipe.map((l) => ({ itemId: l.itemId, qtyPerUnit: String(l.qtyPerUnit) })),
    optionGroups: groups.map((g) => ({
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      options: g.options.map((o) => ({ name: o.name, priceDelta: centsToPesoInput(o.priceDeltaCents), isDefault: o.isDefault })),
    })),
  };
}

async function liveProducts(db: Db) {
  return db
    .select()
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(eq(products.isArchived, false), eq(categories.isActive, true)))
    .orderBy(asc(categories.sortOrder), asc(categories.name), asc(products.sortOrder), asc(products.name));
}

export async function listProductsAdmin(db: Db): Promise<{ category: Category; products: AdminProductRow[] }[]> {
  const rows = await liveProducts(db);
  const stockByProduct = await loadStock(db, rows.map((r) => r.products.id));
  const groups = new Map<string, { category: Category; products: AdminProductRow[] }>();
  for (const { products: p, categories: c } of rows) {
    const entry = groups.get(c.id) ?? { category: c, products: [] };
    entry.products.push({
      id: p.id,
      name: p.name,
      priceCents: p.priceCents,
      imageKey: p.imageKey ?? SAMPLE_PRODUCT_PHOTOS.get(p.slug) ?? null,
      isAvailable: p.isAvailable,
      stock: stockByProduct.get(p.id) ?? productStock([]),
    });
    groups.set(c.id, entry);
  }
  return [...groups.values()];
}

const FALLBACK_POPULAR_SLUGS = new Set([
  "spanish-latte",
  "sea-salt-caramel-latte",
  "matcha-latte",
  "ham-cheese-croissant",
  "tapa-rice-bowl",
]);

/** Returns product IDs that are top-selling (paid, non-cancelled orders), or null if not enough sales yet. */
async function loadPopularProductIds(db: Db, ids: string[]): Promise<Set<string> | null> {
  if (!ids.length) return new Set();
  const sold = await db
    .select({
      productId: orderItems.productId,
      units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(and(inArray(orderItems.productId, ids), eq(orders.paymentStatus, "paid"), ne(orders.status, "cancelled")))
    .groupBy(orderItems.productId)
    .orderBy(desc(sql`sum(${orderItems.quantity})`))
    .limit(5);
  const top = sold.filter((r) => r.productId && r.units >= 3).map((r) => r.productId!);
  return top.length >= 3 ? new Set(top) : null;
}

/** The customer menu: active categories with their non-archived products (sold-out and popular flagged). */
export async function listMenu(db: Db): Promise<MenuCategory[]> {
  const rows = await liveProducts(db);
  const ids = rows.map((r) => r.products.id);
  const [groupsByProduct, stockByProduct, popularIds] = await Promise.all([
    loadOptionGroups(db, ids),
    loadStock(db, ids),
    loadPopularProductIds(db, ids),
  ]);
  const menu = new Map<string, MenuCategory>();
  for (const { products: p, categories: c } of rows) {
    const entry = menu.get(c.id) ?? { id: c.id, name: c.name, slug: c.slug, products: [] };
    entry.products.push({
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      priceCents: p.priceCents,
      imageKey: p.imageKey ?? SAMPLE_PRODUCT_PHOTOS.get(p.slug) ?? null,
      isAvailable: p.isAvailable && isInStock(stockByProduct.get(p.id) ?? productStock([])),
      isPopular: popularIds ? popularIds.has(p.id) : FALLBACK_POPULAR_SLUGS.has(p.slug),
      optionGroups: groupsByProduct.get(p.id) ?? [],
    });
    menu.set(c.id, entry);
  }
  return [...menu.values()];
}
