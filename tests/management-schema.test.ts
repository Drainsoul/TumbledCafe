import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, storeSettings, walletTransactions } from "@/lib/db/schema";
import { ensureStoreSettings } from "@/lib/services/store";
import { createUser } from "@/lib/services/users";
import { createTestDb, violatedConstraint } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let userId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  userId = (await createUser(db, { email: "c@t.test", password: "brew12345", fullName: "Cara" })).id;
});
afterEach(async () => {
  await close();
});

const topup = (clientRequestId: string | null) =>
  db.insert(walletTransactions).values({ userId, amountCents: 100, type: "topup", balanceAfterCents: 1_000_100, clientRequestId });

describe("management schema", () => {
  it("refuses a second ledger row with the same client request id", async () => {
    const id = crypto.randomUUID();
    await topup(id);
    expect(await violatedConstraint(topup(id))).toBe("wallet_tx_client_request_unique");
  });

  it("allows many rows without a client request id", async () => {
    await topup(null);
    expect(await violatedConstraint(topup(null))).toBeNull();
  });

  it("accepts a wallet notification", async () => {
    expect(
      await violatedConstraint(db.insert(notifications).values({ userId, orderId: null, kind: "wallet", title: "Wallet topped up", body: "₱1.00 added." })),
    ).toBeNull();
  });

  it("refuses days_ahead 0", async () => {
    await ensureStoreSettings(db);
    expect(await violatedConstraint(db.update(storeSettings).set({ daysAhead: 0 }).where(eq(storeSettings.id, 1)))).toBe("store_settings_days_ahead_range");
  });
});
