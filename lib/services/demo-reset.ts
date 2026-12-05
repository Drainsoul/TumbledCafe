import { randomBytes } from "node:crypto";
import { eq, notInArray, sql } from "drizzle-orm";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo-accounts";
import { hashPassword } from "@/lib/auth/password";
import { SAMPLE_MENU, sampleProductInput } from "@/lib/catalog/sample-menu";
import { slugify } from "@/lib/catalog/slug";
import type { Db } from "@/lib/db";
import {
  cafeTables,
  categories,
  inventoryItems,
  notifications,
  optionGroups,
  options,
  orderItems,
  orderStatusEvents,
  orders,
  payCodeFailures,
  productIngredients,
  products,
  staffShifts,
  stockMovements,
  storeSettings,
  users,
  walletPayCodes,
  walletTransactions,
} from "@/lib/db/schema";
import { SAMPLE_INVENTORY } from "@/lib/inventory/sample-inventory";
import { SIGNUP_CREDIT_CENTS } from "@/lib/money";
import { productInputSchema } from "@/lib/validation/catalog";
import { setProductRecipe } from "./inventory";
import { ensureStoreSettings } from "./store";

export type DemoResetSummary = {
  preservedDemoUsers: number;
  deletedUsers: number;
  productsRestored: number;
  inventoryItemsRestored: number;
  tablesRestored: number;
};

/**
 * Resets the demo store in one transaction: wipes all visitor accounts, orders, notifications,
 * shifts, stock movements and catalog/inventory/table/settings edits, preserves the 6 DEMO_ACCOUNTS
 * in-place (restoring active status, role, password and ₱10,000 customer balance), and re-seeds
 * the canonical menu, inventory, recipes, tables and store settings.
 */
export async function resetDemoStore(db: Db, demoPassword: string): Promise<DemoResetSummary> {
  if (!demoPassword || demoPassword.length < 8) {
    throw new Error("SEED_DEMO_PASSWORD must be at least 8 characters to reset the demo store.");
  }
  const passwordHash = await hashPassword(demoPassword);
  const demoEmails = DEMO_ACCOUNTS.map((a) => a.email.toLowerCase());

  return db.transaction(async (tx) => {
    // 1. Delete all transactional and catalog/inventory tables in FK-safe order.
    await tx.delete(orderStatusEvents);
    await tx.delete(orderItems);
    await tx.delete(stockMovements);
    await tx.delete(walletTransactions);
    await tx.delete(notifications);
    await tx.delete(walletPayCodes);
    await tx.delete(payCodeFailures);
    await tx.delete(staffShifts);
    await tx.delete(orders);
    await tx.delete(productIngredients);
    await tx.delete(options);
    await tx.delete(optionGroups);
    await tx.delete(products);
    await tx.delete(categories);
    await tx.delete(inventoryItems);
    await tx.delete(cafeTables);
    await tx.delete(storeSettings);

    // 2. Delete all visitor-created accounts, keeping DEMO_ACCOUNTS intact.
    const removed = await tx
      .delete(users)
      .where(notInArray(sql`lower(${users.email})`, demoEmails))
      .returning({ id: users.id });

    // 3. Preserve/restore each demo account in-place (or create if missing).
    let preservedDemoUsers = 0;
    for (const account of DEMO_ACCOUNTS) {
      const credit = account.role === "customer" ? SIGNUP_CREDIT_CENTS : 0;
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(sql`lower(${users.email})`, account.email.toLowerCase()))
        .limit(1);

      let userId: string;
      if (existing) {
        await tx
          .update(users)
          .set({
            fullName: account.fullName,
            role: account.role,
            isActive: true,
            passwordHash,
            walletBalanceCents: credit,
          })
          .where(eq(users.id, existing.id));
        userId = existing.id;
      } else {
        const [inserted] = await tx
          .insert(users)
          .values({
            email: account.email.toLowerCase(),
            fullName: account.fullName,
            role: account.role,
            isActive: true,
            passwordHash,
            walletBalanceCents: credit,
          })
          .returning({ id: users.id });
        userId = inserted.id;
      }
      if (credit > 0) {
        await tx.insert(walletTransactions).values({
          userId,
          amountCents: credit,
          type: "signup_credit",
          balanceAfterCents: credit,
          note: "Test money for trying the store",
          createdBy: null,
        });
      }
      preservedDemoUsers++;
    }

    // 4. Restore default store settings and 8 active cafe tables.
    await ensureStoreSettings(tx);
    const tableCount = 8;
    await tx.insert(cafeTables).values(
      Array.from({ length: tableCount }, (_, i) => ({
        number: i + 1,
        qrToken: randomBytes(24).toString("base64url"),
        isActive: true,
      })),
    );

    // 5. Restore canonical inventory items with opening-stock movements.
    const itemIdByName = new Map<string, string>();
    for (const item of SAMPLE_INVENTORY) {
      const [inserted] = await tx
        .insert(inventoryItems)
        .values({
          name: item.name.trim(),
          unit: item.unit,
          qtyOnHand: item.openingQty,
          lowStockThreshold: item.lowStockThreshold,
        })
        .returning({ id: inventoryItems.id });
      itemIdByName.set(item.name, inserted.id);
      if (item.openingQty > 0) {
        await tx.insert(stockMovements).values({
          itemId: inserted.id,
          delta: item.openingQty,
          qtyAfter: item.openingQty,
          reason: "restock",
          note: "Opening stock",
          createdBy: null,
        });
      }
    }

    // 6. Restore canonical categories, products, option groups, options and recipes.
    let productsRestored = 0;
    for (const [catIndex, section] of SAMPLE_MENU.entries()) {
      const [cat] = await tx
        .insert(categories)
        .values({
          name: section.category,
          slug: slugify(section.category),
          sortOrder: catIndex,
          isActive: true,
        })
        .returning({ id: categories.id });

      for (const [prodIndex, sample] of section.products.entries()) {
        const parsed = productInputSchema.parse(sampleProductInput(sample, cat.id));
        const [prod] = await tx
          .insert(products)
          .values({
            categoryId: cat.id,
            name: parsed.name,
            slug: slugify(parsed.name),
            description: parsed.description,
            priceCents: parsed.priceCents,
            imageKey: parsed.imageKey,
            isAvailable: parsed.isAvailable,
            sortOrder: prodIndex,
          })
          .returning({ id: products.id });

        for (const [gIndex, group] of parsed.optionGroups.entries()) {
          const [gRow] = await tx
            .insert(optionGroups)
            .values({
              productId: prod.id,
              name: group.name,
              minSelect: group.minSelect,
              maxSelect: group.maxSelect,
              sortOrder: gIndex,
            })
            .returning({ id: optionGroups.id });

          if (group.options.length > 0) {
            await tx.insert(options).values(
              group.options.map((opt, oIndex) => ({
                groupId: gRow.id,
                name: opt.name,
                priceDeltaCents: opt.priceDeltaCents,
                isDefault: opt.isDefault,
                sortOrder: oIndex,
              })),
            );
          }
        }

        if (sample.recipe.length > 0) {
          const recipeLines = sample.recipe
            .map(({ item, qty }) => ({ itemId: itemIdByName.get(item), qtyPerUnit: qty }))
            .filter((r): r is { itemId: string; qtyPerUnit: number } => Boolean(r.itemId));
          if (recipeLines.length > 0) {
            await setProductRecipe(tx, prod.id, recipeLines);
          }
        }
        productsRestored++;
      }
    }

    return {
      preservedDemoUsers,
      deletedUsers: removed.length,
      productsRestored,
      inventoryItemsRestored: SAMPLE_INVENTORY.length,
      tablesRestored: tableCount,
    };
  });
}
