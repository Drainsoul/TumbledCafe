import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo-accounts";
import { SAMPLE_MENU } from "@/lib/catalog/sample-menu";
import { cafeTables, categories, inventoryItems, orders, products, storeSettings, users, walletTransactions } from "@/lib/db/schema";
import { SAMPLE_INVENTORY } from "@/lib/inventory/sample-inventory";
import { SIGNUP_CREDIT_CENTS } from "@/lib/money";
import { listMenu } from "@/lib/services/catalog";
import { resetDemoStore } from "@/lib/services/demo-reset";
import { createUser, verifyCredentials } from "@/lib/services/users";
import { createTestDb } from "./helpers/db";

const DEMO_PASSWORD = "demo-reset-password";

describe("resetDemoStore", () => {
  it("preserves demo account IDs, restores their roles/active state/balances, wipes visitor data and restores the sample store", async () => {
    const { db, close } = await createTestDb();
    try {
      // Seed initial demo accounts.
      const initialDemoIds = new Map<string, string>();
      for (const account of DEMO_ACCOUNTS) {
        const created = await createUser(db, { ...account, password: DEMO_PASSWORD });
        initialDemoIds.set(account.email, created.id);
      }

      // Mutate demo accounts like a mischievous visitor/tester might.
      const customerId = initialDemoIds.get("customer@tumbled.test")!;
      const riderId = initialDemoIds.get("rider@tumbled.test")!;
      await db.update(users).set({ walletBalanceCents: 12_345, fullName: "Changed Name" }).where(eq(users.id, customerId));
      await db.update(users).set({ isActive: false, role: "customer" }).where(eq(users.id, riderId));

      // Add a visitor account and a custom category/product.
      const visitor = await createUser(db, {
        email: "visitor@example.test",
        fullName: "Test Visitor",
        password: "visitor-password",
      });
      const [customCat] = await db.insert(categories).values({ name: "Visitor Specials", slug: "visitor-specials", sortOrder: 99 }).returning();
      await db.insert(products).values({
        categoryId: customCat.id,
        name: "Chaos Drink",
        slug: "chaos-drink",
        description: "Added by a tester",
        priceCents: 99900,
      });

      const summary = await resetDemoStore(db, DEMO_PASSWORD);

      expect(summary.preservedDemoUsers).toBe(DEMO_ACCOUNTS.length);
      expect(summary.deletedUsers).toBe(1);
      expect(summary.productsRestored).toBe(SAMPLE_MENU.reduce((n, s) => n + s.products.length, 0));
      expect(summary.inventoryItemsRestored).toBe(SAMPLE_INVENTORY.length);
      expect(summary.tablesRestored).toBe(8);

      // Visitor account is gone; only the 6 demo accounts remain with their original IDs.
      const allUsers = await db.select().from(users);
      expect(allUsers).toHaveLength(DEMO_ACCOUNTS.length);
      expect(allUsers.find((u) => u.id === visitor.id)).toBeUndefined();

      for (const account of DEMO_ACCOUNTS) {
        const row = allUsers.find((u) => u.email === account.email)!;
        expect(row.id).toBe(initialDemoIds.get(account.email));
        expect(row.isActive).toBe(true);
        expect(row.role).toBe(account.role);
        expect(row.fullName).toBe(account.fullName);
        expect(row.walletBalanceCents).toBe(account.role === "customer" ? SIGNUP_CREDIT_CENTS : 0);
        expect(await verifyCredentials(db, account.email, DEMO_PASSWORD)).not.toBeNull();
      }

      // Customer has a clean single signup_credit ledger row.
      const ledger = await db.select().from(walletTransactions).where(eq(walletTransactions.userId, customerId));
      expect(ledger).toHaveLength(1);
      expect(ledger[0]?.amountCents).toBe(SIGNUP_CREDIT_CENTS);
      expect(ledger[0]?.type).toBe("signup_credit");

      // Custom product is gone; canonical menu, inventory, tables and settings are restored.
      const menu = await listMenu(db);
      const totalProducts = menu.reduce((n, c) => n + c.products.length, 0);
      expect(totalProducts).toBe(SAMPLE_MENU.reduce((n, s) => n + s.products.length, 0));
      expect(menu.some((c) => c.slug === "visitor-specials")).toBe(false);
      const items = await db.select().from(inventoryItems);
      expect(items).toHaveLength(SAMPLE_INVENTORY.length);
      expect(items.find((i) => i.name === "Espresso beans")?.qtyOnHand).toBe(5000);
      expect(await db.select().from(cafeTables)).toHaveLength(8);
      expect(await db.select().from(storeSettings)).toHaveLength(1);
      expect(await db.select().from(orders)).toHaveLength(0);
    } finally {
      await close();
    }
  });

  it("creates missing demo accounts on an empty database", async () => {
    const { db, close } = await createTestDb();
    try {
      const summary = await resetDemoStore(db, DEMO_PASSWORD);
      expect(summary.preservedDemoUsers).toBe(DEMO_ACCOUNTS.length);
      expect(summary.deletedUsers).toBe(0);
      expect(await db.select().from(users)).toHaveLength(DEMO_ACCOUNTS.length);
    } finally {
      await close();
    }
  });

  it("refuses a demo password shorter than 8 characters", async () => {
    const { db, close } = await createTestDb();
    try {
      await expect(resetDemoStore(db, "short")).rejects.toThrow(/8/);
    } finally {
      await close();
    }
  });
});
