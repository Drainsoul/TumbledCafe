import { and, asc, count, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { categories, optionGroups, options, products, type Category } from "@/lib/db/schema";
import type { MenuOptionGroup } from "@/lib/catalog/pricing";
import { slugify, uniqueSlug } from "@/lib/catalog/slug";
import { centsToPesoInput } from "@/lib/money";
import type { CategoryInput, ProductFormValues, ProductInput } from "@/lib/validation/catalog";
import { ServiceError } from "./errors";

export type MenuProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  imageKey: string | null;
  isAvailable: boolean;
  optionGroups: MenuOptionGroup[];
};

export type MenuCategory = { id: string; name: string; slug: string; products: MenuProduct[] };

export type AdminProductRow = {
  id: string;
  name: string;
  priceCents: number;
  imageKey: string | null;
  isAvailable: boolean;
};

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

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

async function productSlugTaken(db: Db | Tx, slug: string, exceptId?: string) {
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).limit(1);
  return rows.length > 0 && rows[0].id !== exceptId;
}

async function writeOptionGroups(tx: Tx, productId: string, groups: ProductInput["optionGroups"]) {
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

async function assertActiveCategory(db: Db | Tx, categoryId: string) {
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

async function loadOptionGroups(db: Db, productIds: string[]): Promise<Map<string, MenuOptionGroup[]>> {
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

export async function getProductForEdit(db: Db, id: string): Promise<(ProductFormValues & { id: string; slug: string }) | null> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.isArchived, false)))
    .limit(1);
  if (!row) return null;
  const groups = (await loadOptionGroups(db, [id])).get(id) ?? [];
  return {
    id: row.id,
    slug: row.slug,
    categoryId: row.categoryId,
    name: row.name,
    description: row.description,
    price: centsToPesoInput(row.priceCents),
    isAvailable: row.isAvailable,
    imageKey: row.imageKey,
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
  const groups = new Map<string, { category: Category; products: AdminProductRow[] }>();
  for (const { products: p, categories: c } of rows) {
    const entry = groups.get(c.id) ?? { category: c, products: [] };
    entry.products.push({ id: p.id, name: p.name, priceCents: p.priceCents, imageKey: p.imageKey, isAvailable: p.isAvailable });
    groups.set(c.id, entry);
  }
  return [...groups.values()];
}

/** The customer menu: active categories with their non-archived products (sold-out ones flagged). */
export async function listMenu(db: Db): Promise<MenuCategory[]> {
  const rows = await liveProducts(db);
  const groupsByProduct = await loadOptionGroups(db, rows.map((r) => r.products.id));
  const menu = new Map<string, MenuCategory>();
  for (const { products: p, categories: c } of rows) {
    const entry = menu.get(c.id) ?? { id: c.id, name: c.name, slug: c.slug, products: [] };
    entry.products.push({
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      priceCents: p.priceCents,
      imageKey: p.imageKey,
      isAvailable: p.isAvailable,
      optionGroups: groupsByProduct.get(p.id) ?? [],
    });
    menu.set(c.id, entry);
  }
  return [...menu.values()];
}
