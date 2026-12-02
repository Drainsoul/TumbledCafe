import "./env";
import { getDb } from "../lib/db";
import type { Role } from "../lib/auth/roles";
import { createUser, findUserByEmail } from "../lib/services/users";
import { createCategory, createProduct, listCategories } from "../lib/services/catalog";
import { SAMPLE_MENU } from "../lib/catalog/sample-menu";
import { productInputSchema } from "../lib/validation/catalog";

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
        await createProduct(db, productInputSchema.parse({ ...product, categoryId: category.id, imageKey: null, isAvailable: true }));
      }
    }
    console.log(`sample menu added (${SAMPLE_MENU.reduce((n, s) => n + s.products.length, 0)} products)`);
  } else {
    console.log("menu exists, sample menu skipped");
  }
  console.log("Seed complete.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
