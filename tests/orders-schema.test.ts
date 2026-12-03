import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { categories, orderItems, orders, products, storeSettings } from "@/lib/db/schema";
import { createUser } from "@/lib/services/users";
import { createTestDb, violatedConstraint } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close();
});

const baseOrder = {
  channel: "online" as const,
  fulfillment: "delivery" as const,
  subtotalCents: 1000,
  deliveryFeeCents: 4900,
  totalCents: 5900,
  paymentMethod: "wallet" as const,
  paymentStatus: "paid" as const,
};

async function customer() {
  return createUser(db, { email: "c@t.test", password: "brew12345", fullName: "Cara" });
}

describe("order constraints", () => {
  it("keeps store settings to a single row", async () => {
    await db.insert(storeSettings).values({ id: 1, hours: [] });
    expect(await violatedConstraint(db.insert(storeSettings).values({ id: 2, hours: [] }))).toBe("store_settings_single_row");
  });

  it("refuses an order with neither a customer nor a guest name and token", async () => {
    expect(
      await violatedConstraint(db.insert(orders).values({ ...baseOrder, code: "TC-AAAA", clientRequestId: crypto.randomUUID() })),
    ).toBe("orders_customer_or_guest");
  });

  it("accepts a guest order with a name and token", async () => {
    const [row] = await db
      .insert(orders)
      .values({
        ...baseOrder,
        channel: "qr",
        fulfillment: "table",
        deliveryFeeCents: 0,
        totalCents: 1000,
        paymentMethod: "cash",
        paymentStatus: "unpaid",
        guestName: "Ana",
        guestToken: "x".repeat(32),
        code: "TC-AAAB",
        clientRequestId: crypto.randomUUID(),
      })
      .returning();
    expect(row.status).toBe("placed");
  });

  it("refuses an order whose total isn't subtotal plus fee", async () => {
    const user = await customer();
    expect(
      await violatedConstraint(
        db.insert(orders).values({
          ...baseOrder,
          totalCents: 5000,
          customerId: user.id,
          code: "TC-AAAC",
          clientRequestId: crypto.randomUUID(),
        }),
      ),
    ).toBe("orders_total_matches");
  });

  it("refuses an order item with quantity 0", async () => {
    const user = await customer();
    const [category] = await db.insert(categories).values({ name: "Coffee", slug: "coffee" }).returning();
    const [product] = await db
      .insert(products)
      .values({ categoryId: category.id, name: "Latte", slug: "latte", priceCents: 1000 })
      .returning();
    const [order] = await db
      .insert(orders)
      .values({ ...baseOrder, customerId: user.id, code: "TC-AAAD", clientRequestId: crypto.randomUUID() })
      .returning();
    expect(
      await violatedConstraint(
        db.insert(orderItems).values({
          orderId: order.id,
          productId: product.id,
          productName: "Latte",
          unitPriceCents: 1000,
          options: [],
          optionSummary: "",
          quantity: 0,
          lineTotalCents: 0,
        }),
      ),
    ).toBe("order_items_quantity_range");
  });
});
