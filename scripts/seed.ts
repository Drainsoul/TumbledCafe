import "./env";
import { count, eq } from "drizzle-orm";
import { getDb, type Db } from "../lib/db";
import { inventoryItems, productIngredients, products } from "../lib/db/schema";
import type { Role } from "../lib/auth/roles";
import { createUser, findUserByEmail } from "../lib/services/users";
import { createCategory, createProduct, listCategories } from "../lib/services/catalog";
import { slugify } from "../lib/catalog/slug";
import { SAMPLE_INVENTORY } from "../lib/inventory/sample-inventory";
import { createItem, listItems, setProductRecipe } from "../lib/services/inventory";
import { SAMPLE_MENU } from "../lib/catalog/sample-menu";
import { productInputSchema } from "../lib/validation/catalog";
import { ensureSeedTables, ensureStoreSettings, listActiveTables } from "../lib/services/store";

/**
 * Creates one demo account per role and, on an empty store, the sample menu. Safe to run again.
 * The password comes from SEED_DEMO_PASSWORD so a deployed demo never ships a known owner password.
 */
const DEMO_ACCOUNTS: { email: string; fullName: string; role: Role }[] = [
  { email: "owner@tumbled.test", fullName: "Demo Owner", role: "owner" },
  { email: "manager@tumbled.test", fullName: "Demo Manager", role: "manager" },
  { email: "cashier@tumbled.test", fullName: "Demo Cashier", role: "cashier" },
  { email: "barista@tumbled.test", fullName: "Demo Barista", role: "barista" },
  { email: "rider@tumbled.test", fullName: "Demo Rider", role: "rider" },
  { email: "customer@tumbled.test", fullName: "Demo Customer", role: "customer" },
];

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

  if ((await listCategories(db)).length === 0) {
    for (const [index, section] of SAMPLE_MENU.entries()) {
      const category = await createCategory(db, { name: section.category, sortOrder: index });
      for (const product of section.products) {
        // The schema drops the sample's own `recipe` key; recipes are linked below, once the inventory exists.
        await createProduct(db, productInputSchema.parse({ ...product, categoryId: category.id, imageKey: null, isAvailable: true }));
      }
    }
    console.log(`sample menu added (${SAMPLE_MENU.reduce((n, s) => n + s.products.length, 0)} products)`);
  } else {
    console.log("menu exists, sample menu skipped");
  }
  const [{ itemCount }] = await db.select({ itemCount: count() }).from(inventoryItems);
  if (itemCount === 0) {
    for (const item of SAMPLE_INVENTORY) await createItem(db, item, null);
    console.log(`sample inventory added (${SAMPLE_INVENTORY.length} items)`);
    await linkSampleRecipes(db);
  } else {
    console.log("inventory exists, sample inventory and recipes skipped");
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
