import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { cafeTables, inventoryItems, users } from "@/lib/db/schema";
import { createCategory, createProduct } from "@/lib/services/catalog";
import { placeOrder } from "@/lib/services/checkout";
import { createItem } from "@/lib/services/inventory";
import { advanceOrderStatus, type Staff } from "@/lib/services/operations";
import { ensureSeedTables, ensureStoreSettings } from "@/lib/services/store";
import { createUser } from "@/lib/services/users";
import { productInputSchema } from "@/lib/validation/catalog";
import { checkoutInputSchema } from "@/lib/validation/checkout";

/** 09:00 Thursday 3 Dec 2026 in Manila (UTC+8): the store is open. */
export const NINE_AM = new Date("2026-12-03T01:00:00Z");
export const manila = (iso: string) => new Date(`${iso}+08:00`);
export const ENSAYMADA_CENTS = 9500;

export type Cafe = Awaited<ReturnType<typeof setupCafe>>;

/** A small cafe: two customers, one of each staff role, three tables and an ensaymada with a stocked recipe. */
export async function setupCafe(db: Db) {
  await ensureStoreSettings(db);
  await ensureSeedTables(db, 3);
  const tables = await db.select().from(cafeTables).orderBy(cafeTables.number);
  const user = (email: string, fullName: string, role?: Staff["role"]) =>
    createUser(db, { email, password: "brew12345", fullName, role });
  const cara = await user("cara@t.test", "Cara Santos");
  const ben = await user("ben@t.test", "Ben Cruz");
  const barista = await user("barista@t.test", "Bea Barista", "barista");
  const cashier = await user("cashier@t.test", "Cy Cashier", "cashier");
  const cashier2 = await user("cashier2@t.test", "Cass Two", "cashier");
  const rider = await user("rider@t.test", "Rex Rider", "rider");
  const rider2 = await user("rider2@t.test", "Rhea Two", "rider");
  const manager = await user("manager@t.test", "Mia Manager", "manager");
  const owner = await user("olly.owner@t.test", "Olly Owner", "owner");
  const staff = (u: { id: string; role: Staff["role"] }): Staff => ({ id: u.id, role: u.role });

  const categoryId = (await createCategory(db, { name: "Pastries", sortOrder: 0 })).id;
  const item = await createItem(db, { name: "Ube ensaymada", unit: "pc", lowStockThreshold: 2, openingQty: 20 }, null);
  const ensaymada = await createProduct(
    db,
    productInputSchema.parse({
      categoryId,
      name: "Ube Ensaymada",
      description: "",
      price: "95",
      isAvailable: true,
      imageKey: null,
      optionGroups: [],
      recipe: [{ itemId: item.id, qtyPerUnit: "1" }],
    }),
  );

  const line = (quantity = 1) => [{ productId: ensaymada.id, optionIds: [], quantity }];

  async function order(input: Record<string, unknown>, actor: { id: string; fullName: string } | null, now = NINE_AM) {
    const result = await placeOrder(
      db,
      checkoutInputSchema.parse({ lines: line(), expectedTotalCents: ENSAYMADA_CENTS, clientRequestId: crypto.randomUUID(), ...input }),
      actor,
      now,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    return result.order;
  }

  return {
    tables,
    cara,
    ben,
    barista: staff(barista),
    cashier: staff(cashier),
    cashier2: staff(cashier2),
    rider: staff(rider),
    rider2: staff(rider2),
    manager: staff(manager),
    owner: staff(owner),
    ensaymada,
    itemId: item.id,
    line,
    /** A guest's cash order at table 1 (unpaid). */
    guestTableOrder: () => order({ fulfillment: "table", tableToken: tables[0].qrToken, guestName: "Ana" }, null),
    /** Cara's wallet order at table 2. */
    customerTableOrder: () => order({ fulfillment: "table", tableToken: tables[1].qrToken }, cara),
    /** Cara's wallet pickup at 10:00. */
    customerPickupOrder: (at = manila("2026-12-03T10:00:00")) =>
      order({ fulfillment: "scheduled_pickup", pickupSlotAt: at.toISOString() }, cara),
    /** Cara's wallet delivery. */
    customerDeliveryOrder: () =>
      order(
        { fulfillment: "delivery", deliveryAddress: "12 Mabini St, Makati", contactPhone: "0917 123 4567", expectedTotalCents: ENSAYMADA_CENTS + 4900 },
        cara,
      ),
    /** Cara's wallet delivery, made by the barista and waiting for a rider. */
    readyDeliveryOrder: async () => {
      const placed = await order(
        { fulfillment: "delivery", deliveryAddress: "12 Mabini St, Makati", contactPhone: "0917 123 4567", expectedTotalCents: ENSAYMADA_CENTS + 4900 },
        cara,
      );
      const barista_ = staff(barista);
      await advanceOrderStatus(db, { orderId: placed.id, from: "placed" }, barista_);
      await advanceOrderStatus(db, { orderId: placed.id, from: "preparing" }, barista_);
      return placed;
    },
    stockLeft: async () => (await db.select({ q: inventoryItems.qtyOnHand }).from(inventoryItems).where(eq(inventoryItems.id, item.id)))[0].q,
    balance: async (id: string) => (await db.select({ b: users.walletBalanceCents }).from(users).where(eq(users.id, id)))[0].b,
  };
}
