import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import { placeOrder } from "@/lib/services/checkout";
import { DEFAULT_HOURS, getStoreSettings, updateStoreSettings } from "@/lib/services/store";
import { checkoutInputSchema } from "@/lib/validation/checkout";
import { ENSAYMADA_CENTS, NINE_AM, setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  cafe = await setupCafe(db);
});
afterEach(async () => {
  await close();
});

const settingsInput = (over: Partial<Parameters<typeof updateStoreSettings>[1]> = {}) => ({
  hours: DEFAULT_HOURS,
  slotMinutes: 15,
  prepLeadMinutes: 30,
  daysAhead: 2,
  maxOrdersPerSlot: 10,
  deliveryFeeCents: 4900,
  isAcceptingOrders: true,
  ...over,
});

const delivery = (expectedTotalCents: number) =>
  placeOrder(
    db,
    checkoutInputSchema.parse({
      lines: cafe.line(),
      fulfillment: "delivery",
      deliveryAddress: "12 Mabini St, Makati",
      contactPhone: "0917 123 4567",
      expectedTotalCents,
      clientRequestId: crypto.randomUUID(),
    }),
    cafe.cara,
    NINE_AM,
  );

describe("updateStoreSettings", () => {
  it("saves and returns the new settings", async () => {
    const saved = await updateStoreSettings(db, settingsInput({ slotMinutes: 20, deliveryFeeCents: 6000, isAcceptingOrders: false }));
    expect(saved).toMatchObject({ slotMinutes: 20, deliveryFeeCents: 6000, isAcceptingOrders: false });
    expect((await getStoreSettings(db)).deliveryFeeCents).toBe(6000);
  });
});

describe("placeOrder and settings", () => {
  it("refuses delivery while not taking orders", async () => {
    await updateStoreSettings(db, settingsInput({ isAcceptingOrders: false }));
    const result = await delivery(ENSAYMADA_CENTS + 4900);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.problems.map((p) => p.message)).toEqual(["We're closed right now. You can still book a pickup time."]);
  });

  it("charges the delivery fee saved in settings", async () => {
    await updateStoreSettings(db, settingsInput({ deliveryFeeCents: 6000 }));
    const result = await delivery(ENSAYMADA_CENTS + 6000);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const [row] = await db.select().from(orders).where(eq(orders.id, result.order.id));
    expect([row.deliveryFeeCents, row.totalCents]).toEqual([6000, ENSAYMADA_CENTS + 6000]);
  });
});
