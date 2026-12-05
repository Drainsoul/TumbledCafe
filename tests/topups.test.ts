import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { notifications, users, walletTransactions } from "@/lib/db/schema";
import { searchAccounts, topUpWallet } from "@/lib/services/topups";
import { createUser } from "@/lib/services/users";
import { topUpSchema } from "@/lib/validation/topups";
import { setupCafe, type Cafe } from "./helpers/cafe";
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

const START = 1_000_000;
const input = (over: Partial<Parameters<typeof topUpWallet>[1]> = {}) => ({
  userId: cafe.cara.id,
  amountCents: 50_000,
  note: "Birthday treat",
  clientRequestId: crypto.randomUUID(),
  ...over,
});
const topups = () => db.select().from(walletTransactions).where(eq(walletTransactions.type, "topup"));

describe("topUpWallet", () => {
  it("tops up a wallet with a ledger row and a notification", async () => {
    expect(await topUpWallet(db, input(), cafe.owner)).toEqual({ ok: true, balanceCents: START + 50_000, replayed: false });
    expect(await cafe.balance(cafe.cara.id)).toBe(START + 50_000);
    const [row] = await topups();
    expect(row).toMatchObject({ userId: cafe.cara.id, amountCents: 50_000, balanceAfterCents: START + 50_000, note: "Birthday treat", createdBy: cafe.owner.id });
    const notes = await db.select().from(notifications).where(eq(notifications.userId, cafe.cara.id));
    expect(notes.map((n) => [n.kind, n.orderId, n.title, n.body])).toEqual([["wallet", null, "Wallet topped up", "₱500.00 added to your wallet: Birthday treat."]]);
  });

  it("replays a repeated request without crediting twice", async () => {
    const same = input();
    await topUpWallet(db, same, cafe.owner);
    expect(await topUpWallet(db, same, cafe.owner)).toEqual({ ok: true, balanceCents: START + 50_000, replayed: true });
    expect(await topups()).toHaveLength(1);
    expect(await cafe.balance(cafe.cara.id)).toBe(START + 50_000);
  });

  it("refuses a replayed request id aimed at another account", async () => {
    const same = input();
    await topUpWallet(db, same, cafe.owner);
    expect(await topUpWallet(db, { ...same, userId: cafe.ben.id }, cafe.owner)).toEqual({ ok: false, message: "Something went wrong. Refresh and try again." });
    expect(await cafe.balance(cafe.ben.id)).toBe(START);
  });

  it("refuses a manager", async () => {
    expect(await topUpWallet(db, input(), cafe.manager)).toEqual({ ok: false, message: "Only the owner can top up wallets." });
    expect(await topups()).toEqual([]);
  });

  it("refuses an inactive account", async () => {
    await db.update(users).set({ isActive: false }).where(eq(users.id, cafe.cara.id));
    expect(await topUpWallet(db, input(), cafe.owner)).toEqual({ ok: false, message: "That account isn't active." });
  });

  it("can top up staff too", async () => {
    expect((await topUpWallet(db, input({ userId: cafe.rider.id }), cafe.owner)).ok).toBe(true);
    expect(await cafe.balance(cafe.rider.id)).toBe(50_000);
  });
});

describe("searchAccounts", () => {
  it("finds by email and by name, skips inactive, needs 2 characters", async () => {
    expect((await searchAccounts(db, "cara@")).map((a) => a.email)).toEqual(["cara@t.test"]);
    expect((await searchAccounts(db, "santos")).map((a) => a.fullName)).toEqual(["Cara Santos"]);
    expect(await searchAccounts(db, " c ")).toEqual([]);
    await db.update(users).set({ isActive: false }).where(eq(users.id, cafe.cara.id));
    expect(await searchAccounts(db, "cara")).toEqual([]);
  });

  it("treats % and _ in the query as plain characters", async () => {
    await createUser(db, { email: "under_score@t.test", password: "brew12345", fullName: "Una Score" });
    expect((await searchAccounts(db, "under_s")).map((a) => a.email)).toEqual(["under_score@t.test"]);
    expect(await searchAccounts(db, "a_")).toEqual([]);
    expect(await searchAccounts(db, "%%")).toEqual([]);
  });

  it("returns the balance and role", async () => {
    expect((await searchAccounts(db, "ben@"))[0]).toEqual({ id: cafe.ben.id, fullName: "Ben Cruz", email: "ben@t.test", role: "customer", walletBalanceCents: START });
  });
});

describe("topUpSchema", () => {
  const form = (over: Record<string, string> = {}) => ({ userId: cafe.cara.id, amount: "500", note: "Treat", clientRequestId: crypto.randomUUID(), ...over });
  it("takes ₱1 to ₱50,000", () => {
    expect(topUpSchema.safeParse(form({ amount: "0.50" })).success).toBe(false);
    expect(topUpSchema.parse(form({ amount: "50,000" })).amountCents).toBe(5_000_000);
    expect(topUpSchema.safeParse(form({ amount: "50000.01" })).success).toBe(false);
  });
  it("needs a short note", () => {
    const result = topUpSchema.safeParse(form({ note: "  a " }));
    expect(!result.success && result.error.issues[0].message).toBe("Add a short note (3 to 200 characters).");
  });
});
