import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import {
  inventoryItems,
  productIngredients,
  products,
  stockMovements,
  users,
  type InventoryItem,
  type StockReason,
} from "@/lib/db/schema";
import { MAX_STOCK_QTY, needsRestock, stockStatus, type StockStatus } from "@/lib/inventory/stock";
import { formatQty } from "@/lib/inventory/units";
import type { ItemInput, ItemUpdate, MovementInput, RecipeLine } from "@/lib/validation/inventory";
import { ServiceError, isUniqueViolation } from "./errors";

export type InventoryRow = {
  id: string;
  name: string;
  unit: InventoryItem["unit"];
  qtyOnHand: number;
  lowStockThreshold: number;
  status: StockStatus;
  usedIn: number;
};

export type MovementRow = {
  id: string;
  delta: number;
  reason: StockReason;
  qtyAfter: number;
  note: string | null;
  createdAt: Date;
  byName: string | null;
};

const duplicateName = (name: string) => new ServiceError("CONFLICT", `You already have an item called ${name}.`);

// --- Items --------------------------------------------------------------------------------------

export async function createItem(db: Db, input: ItemInput, byUserId: string | null): Promise<InventoryItem> {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(inventoryItems)
        .values({
          name: input.name,
          unit: input.unit,
          lowStockThreshold: input.lowStockThreshold,
          qtyOnHand: input.openingQty,
        })
        .returning();
      if (input.openingQty > 0) {
        await tx.insert(stockMovements).values({
          itemId: row.id,
          delta: input.openingQty,
          reason: "restock",
          qtyAfter: input.openingQty,
          note: "Opening stock",
          createdBy: byUserId,
        });
      }
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(input.name);
    throw error;
  }
}

export async function updateItem(db: Db, id: string, input: ItemUpdate): Promise<InventoryItem> {
  try {
    const [row] = await db
      .update(inventoryItems)
      .set({ name: input.name, lowStockThreshold: input.lowStockThreshold, updatedAt: new Date() })
      .where(and(eq(inventoryItems.id, id), eq(inventoryItems.isArchived, false)))
      .returning();
    if (!row) throw new ServiceError("NOT_FOUND", "That item no longer exists.");
    return row;
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(input.name);
    throw error;
  }
}

/** Soft-deletes the item. Refused while a product that isn't archived still uses it in a recipe. */
export async function archiveItem(db: Db, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [item] = await tx
      .select({ id: inventoryItems.id })
      .from(inventoryItems)
      .where(and(eq(inventoryItems.id, id), eq(inventoryItems.isArchived, false)))
      .for("update");
    if (!item) throw new ServiceError("NOT_FOUND", "That item no longer exists.");
    const uses = await listRecipeUses(tx, id);
    if (uses.length > 0) {
      throw new ServiceError("CONFLICT", `Remove it from these recipes first: ${uses.map((u) => u.name).join(", ")}.`);
    }
    await tx.update(inventoryItems).set({ isArchived: true, updatedAt: new Date() }).where(eq(inventoryItems.id, id));
  });
}

// --- Recipes ------------------------------------------------------------------------------------

/**
 * Replaces the product's recipe. Locks the referenced item rows (in id order) so an item can't be
 * archived while a recipe that uses it is being saved. Takes a transaction so the lock, the delete
 * and the insert are always one atomic step.
 */
export async function setProductRecipe(db: DbTx, productId: string, recipe: RecipeLine[]): Promise<void> {
  if (recipe.length > 0) {
    const ids = [...new Set(recipe.map((l) => l.itemId))];
    const found = await db
      .select({ id: inventoryItems.id })
      .from(inventoryItems)
      .where(and(inArray(inventoryItems.id, ids), eq(inventoryItems.isArchived, false)))
      .orderBy(asc(inventoryItems.id))
      .for("update");
    if (found.length !== ids.length) {
      throw new ServiceError("INVALID_INPUT", "One of the recipe items no longer exists.");
    }
  }
  await db.delete(productIngredients).where(eq(productIngredients.productId, productId));
  if (recipe.length > 0) {
    await db
      .insert(productIngredients)
      .values(recipe.map((l) => ({ productId, itemId: l.itemId, qtyPerUnit: l.qtyPerUnit })));
  }
}

// --- Stock movements ----------------------------------------------------------------------------

/** Locks the item row, applies one restock, waste or count, and logs it. */
export async function recordMovement(
  db: Db,
  itemId: string,
  input: MovementInput,
  byUserId: string | null,
): Promise<{ qtyAfter: number }> {
  return db.transaction(async (tx) => {
    const [item] = await tx
      .select()
      .from(inventoryItems)
      .where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.isArchived, false)))
      .for("update");
    if (!item) throw new ServiceError("NOT_FOUND", "That item no longer exists.");

    const delta =
      input.kind === "restock" ? input.amount : input.kind === "waste" ? -input.amount : input.amount - item.qtyOnHand;
    const qtyAfter = item.qtyOnHand + delta;

    if (input.kind === "adjust" && delta === 0) {
      throw new ServiceError("CONFLICT", "That's already the count on hand.");
    }
    if (qtyAfter < 0) throw new ServiceError("CONFLICT", `Only ${formatQty(item.qtyOnHand, item.unit)} on hand.`);
    if (qtyAfter > MAX_STOCK_QTY) {
      throw new ServiceError("CONFLICT", `That would be more than ${formatQty(MAX_STOCK_QTY, item.unit)} on hand.`);
    }

    await tx
      .update(inventoryItems)
      .set({ qtyOnHand: qtyAfter, updatedAt: new Date() })
      .where(eq(inventoryItems.id, itemId));
    await tx.insert(stockMovements).values({
      itemId,
      delta,
      reason: input.kind,
      qtyAfter,
      note: input.note,
      createdBy: byUserId,
    });
    return { qtyAfter };
  });
}

// --- Order hooks (called by M4 placeOrder and M5 cancelOrder inside their transaction) ----------

/**
 * Takes the ingredients for an order's lines out of stock. Sums the need per item across all lines,
 * locks the item rows in id order, and refuses with OUT_OF_STOCK naming the first short line.
 * Lines whose product has no recipe are ignored.
 * Callers (M4 placeOrder, M5 cancelOrder) must lock or status-gate the order row first. The unique
 * indexes on stock_movements (order_id, item_id) per reason are only the backstop: a violation
 * surfaces as a raw DB error, not a ServiceError.
 * Callers must call `updateTag("menu")` after their transaction commits, so the cached menu shows
 * new sell-outs. If a caller locks `products` rows, it must do so before calling this hook
 * (lock order: products, then inventory items in id order).
 */
export async function deductStockForOrder(
  tx: DbTx,
  orderId: string,
  lines: { productId: string; quantity: number }[],
  byUserId: string | null,
): Promise<void> {
  const productIds = [...new Set(lines.map((l) => l.productId))];
  if (productIds.length === 0) return;
  const recipe = await tx
    .select({
      productId: productIngredients.productId,
      itemId: productIngredients.itemId,
      qtyPerUnit: productIngredients.qtyPerUnit,
    })
    .from(productIngredients)
    .where(inArray(productIngredients.productId, productIds));
  if (recipe.length === 0) return;

  const recipeByProduct = new Map<string, { itemId: string; qtyPerUnit: number }[]>();
  for (const r of recipe) {
    const list = recipeByProduct.get(r.productId) ?? [];
    list.push(r);
    recipeByProduct.set(r.productId, list);
  }

  const need = new Map<string, number>();
  for (const l of lines) {
    for (const r of recipeByProduct.get(l.productId) ?? []) {
      need.set(r.itemId, (need.get(r.itemId) ?? 0) + r.qtyPerUnit * l.quantity);
    }
  }

  const locked = await tx
    .select({ id: inventoryItems.id, qtyOnHand: inventoryItems.qtyOnHand })
    .from(inventoryItems)
    .where(inArray(inventoryItems.id, [...need.keys()]))
    .orderBy(asc(inventoryItems.id))
    .for("update");
  const onHand = new Map(locked.map((i) => [i.id, i.qtyOnHand]));
  const isShort = (itemId: string) => (onHand.get(itemId) ?? 0) < (need.get(itemId) ?? 0);

  for (const l of lines) {
    if ((recipeByProduct.get(l.productId) ?? []).some((r) => isShort(r.itemId))) {
      const [product] = await tx.select({ name: products.name }).from(products).where(eq(products.id, l.productId));
      throw new ServiceError("OUT_OF_STOCK", `${product?.name ?? "That item"} is sold out right now.`);
    }
  }

  for (const item of locked) {
    const amount = need.get(item.id)!;
    const qtyAfter = item.qtyOnHand - amount;
    await tx
      .update(inventoryItems)
      .set({ qtyOnHand: qtyAfter, updatedAt: new Date() })
      .where(eq(inventoryItems.id, item.id));
    await tx.insert(stockMovements).values({
      itemId: item.id,
      delta: -amount,
      reason: "order",
      qtyAfter,
      orderId,
      createdBy: byUserId,
    });
  }
}

/**
 * Puts an order's deducted stock back. Does nothing if the order was already restored.
 * Callers (M4 placeOrder, M5 cancelOrder) must lock or status-gate the order row first. The unique
 * indexes on stock_movements (order_id, item_id) per reason are only the backstop: a violation
 * surfaces as a raw DB error, not a ServiceError.
 * Callers must call `updateTag("menu")` after their transaction commits, so the cached menu shows
 * restored stock. If a caller locks `products` rows, it must do so before calling this hook
 * (lock order: products, then inventory items in id order).
 */
export async function restoreStockForOrder(tx: DbTx, orderId: string, byUserId: string | null): Promise<void> {
  const existing = await tx
    .select({ reason: stockMovements.reason, itemId: stockMovements.itemId, delta: stockMovements.delta })
    .from(stockMovements)
    .where(and(eq(stockMovements.orderId, orderId), inArray(stockMovements.reason, ["order", "cancel"])));
  if (existing.some((m) => m.reason === "cancel")) return;

  const back = new Map<string, number>();
  for (const m of existing) back.set(m.itemId, (back.get(m.itemId) ?? 0) - m.delta);
  if (back.size === 0) return;

  const locked = await tx
    .select({ id: inventoryItems.id, qtyOnHand: inventoryItems.qtyOnHand })
    .from(inventoryItems)
    .where(inArray(inventoryItems.id, [...back.keys()]))
    .orderBy(asc(inventoryItems.id))
    .for("update");
  for (const item of locked) {
    const amount = back.get(item.id)!;
    const qtyAfter = item.qtyOnHand + amount;
    await tx
      .update(inventoryItems)
      .set({ qtyOnHand: qtyAfter, updatedAt: new Date() })
      .where(eq(inventoryItems.id, item.id));
    await tx.insert(stockMovements).values({
      itemId: item.id,
      delta: amount,
      reason: "cancel",
      qtyAfter,
      orderId,
      createdBy: byUserId,
    });
  }
}

// --- Reads --------------------------------------------------------------------------------------

export async function listItems(db: Db): Promise<InventoryRow[]> {
  const rows = await db
    .select()
    .from(inventoryItems)
    .where(eq(inventoryItems.isArchived, false))
    .orderBy(asc(inventoryItems.name));
  if (rows.length === 0) return [];
  const uses = await db
    .select({ itemId: productIngredients.itemId, n: count() })
    .from(productIngredients)
    .innerJoin(products, eq(products.id, productIngredients.productId))
    .where(and(eq(products.isArchived, false), inArray(productIngredients.itemId, rows.map((r) => r.id))))
    .groupBy(productIngredients.itemId);
  const usedIn = new Map(uses.map((u) => [u.itemId, u.n]));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    qtyOnHand: r.qtyOnHand,
    lowStockThreshold: r.lowStockThreshold,
    status: stockStatus(r.qtyOnHand, r.lowStockThreshold),
    usedIn: usedIn.get(r.id) ?? 0,
  }));
}

export async function getItem(db: Db, id: string): Promise<InventoryItem | null> {
  const [row] = await db
    .select()
    .from(inventoryItems)
    .where(and(eq(inventoryItems.id, id), eq(inventoryItems.isArchived, false)))
    .limit(1);
  return row ?? null;
}

export async function listMovements(db: Db, itemId: string, limit = 50): Promise<MovementRow[]> {
  return db
    .select({
      id: stockMovements.id,
      delta: stockMovements.delta,
      reason: stockMovements.reason,
      qtyAfter: stockMovements.qtyAfter,
      note: stockMovements.note,
      createdAt: stockMovements.createdAt,
      byName: users.fullName,
    })
    .from(stockMovements)
    .leftJoin(users, eq(users.id, stockMovements.createdBy))
    .where(eq(stockMovements.itemId, itemId))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(limit);
}

/** Non-archived products whose recipe uses the item. */
export async function listRecipeUses(db: Db | DbTx, itemId: string): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: products.id, name: products.name })
    .from(productIngredients)
    .innerJoin(products, eq(products.id, productIngredients.productId))
    .where(and(eq(productIngredients.itemId, itemId), eq(products.isArchived, false)))
    .orderBy(asc(products.name));
}

export async function countItemsNeedingRestock(db: Db): Promise<number> {
  const rows = await listItems(db);
  return rows.filter((r) => needsRestock(r.status)).length;
}

/** Item count and restock count for the admin overview, from one read. */
export async function getStockSummary(db: Db): Promise<{ total: number; needRestock: number }> {
  const rows = await listItems(db);
  return { total: rows.length, needRestock: rows.filter((r) => needsRestock(r.status)).length };
}
