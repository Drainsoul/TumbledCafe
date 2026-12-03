import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { orders, users } from "@/lib/db/schema";
import { chargeWallet } from "@/lib/services/wallet";
import { SIGNUP_CREDIT_CENTS } from "@/lib/money";
import { ServiceError } from "@/lib/services/errors";
import {
  createUser,
  findUserByEmail,
  listWalletTransactions,
  registerCustomer,
  verifyCredentials,
} from "@/lib/services/users";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close();
});

const ana = { email: "Ana@Example.com ", password: "latte1234", fullName: "Ana Santos" };

describe("registerCustomer", () => {
  it("creates a customer with ₱10,000 test credit recorded in the wallet ledger", async () => {
    const user = await registerCustomer(db, ana);

    expect(user.role).toBe("customer");
    expect(user.email).toBe("ana@example.com");
    expect(user.walletBalanceCents).toBe(SIGNUP_CREDIT_CENTS);

    const ledger = await listWalletTransactions(db, user.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      type: "signup_credit",
      amountCents: SIGNUP_CREDIT_CENTS,
      balanceAfterCents: SIGNUP_CREDIT_CENTS,
    });
  });

  it("never stores the plain password", async () => {
    const user = await registerCustomer(db, ana);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row.passwordHash).not.toContain(ana.password);
    expect(row.passwordHash.startsWith("$2")).toBe(true);
  });

  it("rejects a second account with the same email, ignoring case", async () => {
    await registerCustomer(db, ana);
    const again = registerCustomer(db, { ...ana, email: "ANA@example.com" });
    await expect(again).rejects.toBeInstanceOf(ServiceError);
    await expect(again).rejects.toMatchObject({ code: "EMAIL_TAKEN" });
  });

  it("does not credit staff accounts", async () => {
    const staff = await createUser(db, { email: "jo@tumbled.test", password: "brew12345", fullName: "Jo", role: "barista" });
    expect(staff.walletBalanceCents).toBe(0);
    expect(await listWalletTransactions(db, staff.id)).toHaveLength(0);
  });
});

describe("verifyCredentials", () => {
  it("returns the user for the right password, ignoring email case", async () => {
    await registerCustomer(db, ana);
    const user = await verifyCredentials(db, "ANA@EXAMPLE.COM", ana.password);
    expect(user?.fullName).toBe("Ana Santos");
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("returns null for a wrong password or unknown email", async () => {
    await registerCustomer(db, ana);
    expect(await verifyCredentials(db, ana.email, "wrong-pass1")).toBeNull();
    expect(await verifyCredentials(db, "nobody@example.com", ana.password)).toBeNull();
  });

  it("returns null for a deactivated account", async () => {
    const user = await registerCustomer(db, ana);
    await db.update(users).set({ isActive: false }).where(eq(users.id, user.id));
    expect(await verifyCredentials(db, ana.email, ana.password)).toBeNull();
    expect((await findUserByEmail(db, ana.email))?.isActive).toBe(false);
  });
});

describe("wallet constraint", () => {
  it("refuses a negative balance at the database level", async () => {
    const user = await registerCustomer(db, ana);
    await expect(db.update(users).set({ walletBalanceCents: -1 }).where(eq(users.id, user.id))).rejects.toThrow();
  });
});

describe("wallet history", () => {
  it("links a payment to its order code", async () => {
    const user = await registerCustomer(db, ana);
    const [order] = await db
      .insert(orders)
      .values({
        code: "TC-4F7K",
        customerId: user.id,
        channel: "online",
        fulfillment: "delivery",
        subtotalCents: 9500,
        deliveryFeeCents: 4900,
        totalCents: 14400,
        paymentMethod: "wallet",
        paymentStatus: "paid",
        clientRequestId: crypto.randomUUID(),
      })
      .returning();
    await db.transaction((tx) => chargeWallet(tx, user.id, 14400, order.id, "Order TC-4F7K"));
    const [payment, credit] = await listWalletTransactions(db, user.id);
    expect(payment).toMatchObject({ type: "payment", amountCents: -14400, orderCode: "TC-4F7K" });
    expect(credit).toMatchObject({ type: "signup_credit", orderCode: null });
  });
});
