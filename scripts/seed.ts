import "./env";
import { count, eq } from "drizzle-orm";
import { getDb, type Db } from "../lib/db";
import { inventoryItems, productIngredients, products } from "../lib/db/schema";
import { DEMO_ACCOUNTS } from "../lib/auth/demo-accounts";
import { createUser, findUserByEmail } from "../lib/services/users";
import { createCategory, createProduct, listCategories, updateProduct } from "../lib/services/catalog";
import { slugify } from "../lib/catalog/slug";
import { SAMPLE_INVENTORY } from "../lib/inventory/sample-inventory";
import { createItem, listItems, setProductRecipe } from "../lib/services/inventory";
import { SAMPLE_MENU, sampleProductInput } from "../lib/catalog/sample-menu";
import { productInputSchema } from "../lib/validation/catalog";
import { ensureSeedTables, ensureStoreSettings, listActiveTables } from "../lib/services/store";

/**
 * Creates one demo account per role and, on an empty store, the sample menu. Safe to run again.
 * The password comes from SEED_DEMO_PASSWORD so a deployed demo never ships a known owner password.
 */
async function main() {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("Set SEED_DEMO_PASSWORD (8+ characters) in .env.local before seeding.");
  }
  const db = getDb();
  for (const account of DEMO_ACCOUNTS) {
    if (await findUserByEmail(db, account.email)) {
      console.log(`exists   ${account.role.padEnd(8)} ${account.email}`);
      continue;
    }
    await createUser(db, { ...account, password });
    console.log(`created  ${account.role.padEnd(8)} ${account.email}`);
  }

  const existingCategories = await listCategories(db);
  const categoryIdBySlug = new Map(existingCategories.map((c) => [c.slug, c.id]));
  const syncOptions = process.env.SYNC_SAMPLE_OPTIONS === "1";
  let addedProducts = 0;
  let updatedOptions = 0;
  for (const [index, section] of SAMPLE_MENU.entries()) {
    const slug = slugify(section.category);
    const categoryId = categoryIdBySlug.get(slug) ?? (await createCategory(db, { name: section.category, sortOrder: index })).id;
    categoryIdBySlug.set(slug, categoryId);
    for (const product of section.products) {
      const productSlug = slugify(product.name);
      const [existing] = await db
        .select({ id: products.id, imageKey: products.imageKey, isAvailable: products.isAvailable })
        .from(products)
        .where(eq(products.slug, productSlug))
        .limit(1);
      if (existing) {
        if (syncOptions) {
          const keepUploaded = existing.imageKey?.startsWith("products/") ? existing.imageKey : product.imageKey;
          const parsed = productInputSchema.parse({
            ...sampleProductInput(product, categoryId),
            imageKey: keepUploaded,
            isAvailable: existing.isAvailable,
            recipe: undefined,
          });
          await updateProduct(db, existing.id, parsed);
          updatedOptions++;
        } else if (!existing.imageKey && product.imageKey) {
          await db.update(products).set({ imageKey: product.imageKey }).where(eq(products.id, existing.id));
        }
        continue;
      }
      // Recipes are linked below, once the inventory exists.
      await createProduct(db, productInputSchema.parse(sampleProductInput(product, categoryId)));
      addedProducts++;
    }
  }
  console.log(
    addedProducts > 0 || updatedOptions > 0
      ? `sample menu synced (${addedProducts} added, ${updatedOptions} options updated)`
      : "sample menu already up to date",
  );
  const [{ itemCount }] = await db.select({ itemCount: count() }).from(inventoryItems);
  if (itemCount === 0) {
    for (const item of SAMPLE_INVENTORY) await createItem(db, item, null);
    console.log(`sample inventory added (${SAMPLE_INVENTORY.length} items)`);
  } else {
    console.log("inventory exists, sample inventory skipped");
  }
  if (addedProducts > 0 || itemCount === 0) {
    await linkSampleRecipes(db);
  }
  await ensureStoreSettings(db);
  console.log("store settings ready");
  console.log(`tables ready (${await ensureSeedTables(db)} added)`);
  for (const table of await listActiveTables(db)) {
    console.log(`table ${String(table.number).padEnd(3)} /t/${table.qrToken}`);
  }
  console.log("Seed complete.");
  process.exit(0);
}

/** Runs only right after the sample inventory is added, so a recipe a manager cleared never comes back. */
async function linkSampleRecipes(db: Db) {
  const itemIds = new Map((await listItems(db)).map((item) => [item.name, item.id]));
  let linked = 0;
  for (const product of SAMPLE_MENU.flatMap((section) => section.products)) {
    const [row] = await db.select({ id: products.id }).from(products).where(eq(products.slug, slugify(product.name))).limit(1);
    if (!row) continue;
    const [{ lines }] = await db.select({ lines: count() }).from(productIngredients).where(eq(productIngredients.productId, row.id));
    if (lines > 0) continue;
    const missing = product.recipe.find(({ item }) => !itemIds.has(item));
    if (missing) {
      console.warn(`skipped  recipe for ${product.name}: no inventory item named "${missing.item}"`);
      continue;
    }
    const recipe = product.recipe.map(({ item, qty }) => ({ itemId: itemIds.get(item)!, qtyPerUnit: qty }));
    await db.transaction((tx) => setProductRecipe(tx, row.id, recipe));
    linked++;
  }
  console.log(`sample recipes linked (${linked} products)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
