import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { payCodeFailures, users, walletPayCodes } from "@/lib/db/schema";
import {
  PAY_CODE_TTL_MS,
  claimPayCode,
  createPayCode,
  getLivePayCode,
  isPayCodeLockedOut,
  beginPayCodeAttempt,
  clearPayCodeAttempt,
  markPayCodeUsed,
} from "@/lib/services/pay-codes";
import { createUser } from "@/lib/services/users";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let cara: string;
let ben: string;
let cashier: string;
const NOW = new Date("2026-12-03T01:00:00Z");
const later = (ms: number) => new Date(NOW.getTime() + ms);

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  cara = (await createUser(db, { email: "cara@t.test", password: "brew12345", fullName: "Cara Santos" })).id;
  ben = (await createUser(db, { email: "ben@t.test", password: "brew12345", fullName: "Ben Cruz" })).id;
  cashier = (await createUser(db, { email: "cy@t.test", password: "brew12345", fullName: "Cy", role: "cashier" })).id;
});
afterEach(async () => {
  await close();
});

const claim = (code: string, now = NOW) => db.transaction((tx) => claimPayCode(tx, code, now));

describe("pay codes", () => {
  it("makes a six-digit code that lasts five minutes", async () => {
    const { code, expiresAt } = await createPayCode(db, cara, NOW);
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(expiresAt.getTime() - NOW.getTime()).toBe(PAY_CODE_TTL_MS);
    expect(await getLivePayCode(db, cara, NOW)).toEqual({ code, expiresAt });
    expect(await claim(code)).toEqual({ ok: true, codeId: expect.any(String), userId: cara, fullName: "Cara Santos" });
  });

  it("keeps one live code per person", async () => {
    const first = await createPayCode(db, cara, NOW, { randomCode: () => "111111" });
    const second = await createPayCode(db, cara, later(1000), { randomCode: () => "222222" });
    expect(await claim(first.code, later(2000))).toEqual({ ok: false, reason: "invalid" });
    expect((await claim(second.code, later(2000))).ok).toBe(true);
    expect((await getLivePayCode(db, cara, later(2000)))?.code).toBe("222222");
  });

  it("refuses expired and used codes, and codes of inactive accounts", async () => {
    const expired = await createPayCode(db, cara, NOW, { randomCode: () => "333333" });
    expect(await claim(expired.code, later(PAY_CODE_TTL_MS))).toEqual({ ok: false, reason: "invalid" });
    expect(await getLivePayCode(db, cara, later(PAY_CODE_TTL_MS))).toBeNull();

    const used = await createPayCode(db, cara, NOW, { randomCode: () => "444444" });
    const claimed = await claim(used.code);
    if (!claimed.ok) throw new Error("expected a claim");
    await db.transaction((tx) => markPayCodeUsed(tx, claimed.codeId, null, NOW));
    expect(await claim(used.code)).toEqual({ ok: false, reason: "invalid" });

    const bens = await createPayCode(db, ben, NOW, { randomCode: () => "555555" });
    await db.update(users).set({ isActive: false }).where(eq(users.id, ben));
    expect(await claim(bens.code)).toEqual({ ok: false, reason: "invalid" });
  });

  it("tries again when the random code is already live for someone else", async () => {
    await createPayCode(db, ben, NOW, { randomCode: () => "111111" });
    const codes = ["111111", "111111", "222222"];
    const made = await createPayCode(db, cara, NOW, { randomCode: () => codes.shift()! });
    expect(made.code).toBe("222222");
    expect(await db.select().from(walletPayCodes)).toHaveLength(2);
  });

  it("lets the digits of an expired, unused code be handed out again", async () => {
    await createPayCode(db, ben, NOW, { randomCode: () => "777777" });
    const made = await createPayCode(db, cara, later(PAY_CODE_TTL_MS), { randomCode: () => "777777" });
    expect(made.code).toBe("777777");
    expect((await claim("777777", later(PAY_CODE_TTL_MS))).ok && true).toBe(true);
  });

  it("counts every attempt before the lookup, so five attempts are allowed and the sixth is locked", async () => {
    const attempts = [];
    for (let i = 0; i < 6; i++) attempts.push(await beginPayCodeAttempt(db, cashier, NOW));
    expect(attempts.map((a) => a.locked)).toEqual([false, false, false, false, false, true]);
    expect(await db.select().from(payCodeFailures)).toHaveLength(6);
  });

  it("can't be raced: many attempts at once still lock all but five", async () => {
    const attempts = await Promise.all(Array.from({ length: 12 }, () => beginPayCodeAttempt(db, cashier, NOW)));
    expect(attempts.filter((a) => !a.locked).length).toBeLessThanOrEqual(5);
  });

  it("forgets an attempt that succeeded or failed for another reason", async () => {
    for (let i = 0; i < 4; i++) await beginPayCodeAttempt(db, cashier, NOW);
    const ok = await beginPayCodeAttempt(db, cashier, NOW);
    await clearPayCodeAttempt(db, ok.attemptId);
    expect((await beginPayCodeAttempt(db, cashier, NOW)).locked).toBe(false);
  });

  it("forgets attempts older than ten minutes, and keeps cashiers separate", async () => {
    for (let i = 0; i < 5; i++) await beginPayCodeAttempt(db, cashier, NOW);
    expect(await isPayCodeLockedOut(db, cashier, NOW)).toBe(true);
    expect(await isPayCodeLockedOut(db, cashier, later(10 * 60_000 + 1000))).toBe(false);
    const other = (await createUser(db, { email: "c2@t.test", password: "brew12345", fullName: "C2", role: "cashier" })).id;
    expect((await beginPayCodeAttempt(db, other, NOW)).locked).toBe(false);
  });
});
