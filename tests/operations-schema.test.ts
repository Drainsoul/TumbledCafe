import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, orders, walletPayCodes, walletTransactions, type NotificationKind } from "@/lib/db/schema";
import { createUser } from "@/lib/services/users";
import { createTestDb, violatedConstraint } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let userId: string;
let orderId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  userId = (await createUser(db, { email: "c@t.test", password: "brew12345", fullName: "Cara" })).id;
  const [order] = await db
    .insert(orders)
    .values({
      code: "TC-AAAA",
      customerId: userId,
      channel: "online",
      fulfillment: "scheduled_pickup",
      subtotalCents: 1000,
      totalCents: 1000,
      paymentMethod: "wallet",
      paymentStatus: "paid",
      clientRequestId: crypto.randomUUID(),
    })
    .returning();
  orderId = order.id;
});
afterEach(async () => {
  await close();
});

const refund = () =>
  db.insert(walletTransactions).values({ userId, amountCents: 1000, type: "refund", balanceAfterCents: 1_001_000, orderId });

const payCode = (code: string, usedAt: Date | null = null) =>
  db.insert(walletPayCodes).values({ userId, code, expiresAt: new Date(Date.now() + 300_000), usedAt });

describe("operations constraints", () => {
  it("allows only one refund per order", async () => {
    await refund();
    expect(await violatedConstraint(refund())).toBe("wallet_tx_one_refund_per_order");
  });

  it("keeps live pay codes unique, but lets a used code's digits come back", async () => {
    await payCode("123456");
    expect(await violatedConstraint(payCode("123456"))).toBe("wallet_pay_codes_live_code_unique");
    await payCode("654321", new Date());
    expect(await violatedConstraint(payCode("654321"))).toBeNull();
  });

  it("refuses a pay code that isn't six digits", async () => {
    expect(await violatedConstraint(payCode("12a456"))).toBe("wallet_pay_codes_code_format");
  });

  it("refuses an unknown notification kind", async () => {
    expect(
      await violatedConstraint(db.insert(notifications).values({ userId, orderId, kind: "other" as NotificationKind, title: "t", body: "b" })),
    ).toBe("notifications_kind_valid");
  });
});
