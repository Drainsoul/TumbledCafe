import { randomInt } from "node:crypto";
import { and, count, desc, eq, gt, isNull, lte, or } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import { payCodeFailures, users, walletPayCodes } from "@/lib/db/schema";
import { violatedConstraintName } from "./errors";

export const PAY_CODE_TTL_MS = 5 * 60_000;
export const PAY_CODE_MAX_FAILURES = 5;
export const PAY_CODE_FAILURE_WINDOW_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;

const randomPayCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

const live = (now: Date) => and(isNull(walletPayCodes.usedAt), gt(walletPayCodes.expiresAt, now));

/**
 * Make a fresh pay code for the person's wallet. Any unused code they had is removed, so each
 * person has at most one live code. Retries when the random digits are already live for someone else.
 */
export async function createPayCode(
  db: Db,
  userId: string,
  now: Date,
  deps: { randomCode?: () => string } = {},
): Promise<{ code: string; expiresAt: Date }> {
  const random = deps.randomCode ?? randomPayCode;
  const expiresAt = new Date(now.getTime() + PAY_CODE_TTL_MS);
  return db.transaction(async (tx) => {
    // Unused codes are worthless once replaced or expired. Deleting them keeps their digits out of
    // the live-code index, which can't expire rows by time. Used codes stay as the record of a payment.
    await tx
      .delete(walletPayCodes)
      .where(and(isNull(walletPayCodes.usedAt), or(eq(walletPayCodes.userId, userId), lte(walletPayCodes.expiresAt, now))));
    for (let attempt = 1; ; attempt++) {
      const code = random();
      try {
        // A savepoint, so a clash on the live-code index doesn't abort the whole transaction.
        await tx.transaction(async (sp) => {
          await sp.insert(walletPayCodes).values({ userId, code, expiresAt, createdAt: now });
        });
        return { code, expiresAt };
      } catch (error) {
        if (violatedConstraintName(error) !== "wallet_pay_codes_live_code_unique" || attempt >= MAX_ATTEMPTS) throw error;
      }
    }
  });
}

/** The person's current code, for showing on the wallet page. */
export async function getLivePayCode(db: Db, userId: string, now: Date): Promise<{ code: string; expiresAt: Date } | null> {
  const [row] = await db
    .select({ code: walletPayCodes.code, expiresAt: walletPayCodes.expiresAt })
    .from(walletPayCodes)
    .where(and(eq(walletPayCodes.userId, userId), live(now)))
    .orderBy(desc(walletPayCodes.createdAt))
    .limit(1);
  return row ?? null;
}

/** Whether the cashier has used up their attempts (for showing a warning; the POS relies on beginPayCodeAttempt). */
export async function isPayCodeLockedOut(db: Db | DbTx, staffId: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - PAY_CODE_FAILURE_WINDOW_MS);
  const [row] = await db
    .select({ n: count() })
    .from(payCodeFailures)
    .where(and(eq(payCodeFailures.staffId, staffId), gt(payCodeFailures.createdAt, since)));
  return (row?.n ?? 0) >= PAY_CODE_MAX_FAILURES;
}

/**
 * Start a POS wallet attempt: record it first, then count. Recording before counting makes the
 * limit hold under concurrency: of any number of simultaneous attempts, at most five see a count
 * of five or fewer. Run it outside the POS transaction so the record survives a rollback, and
 * `clearPayCodeAttempt` it when the code turned out to be right (or the attempt failed for
 * another reason, such as the balance). A wrong code keeps its record: that is the failure.
 */
export async function beginPayCodeAttempt(db: Db, staffId: string, now: Date): Promise<{ attemptId: string; locked: boolean }> {
  const [attempt] = await db.insert(payCodeFailures).values({ staffId, createdAt: now }).returning({ id: payCodeFailures.id });
  const since = new Date(now.getTime() - PAY_CODE_FAILURE_WINDOW_MS);
  const [row] = await db
    .select({ n: count() })
    .from(payCodeFailures)
    .where(and(eq(payCodeFailures.staffId, staffId), gt(payCodeFailures.createdAt, since)));
  return { attemptId: attempt.id, locked: (row?.n ?? 0) > PAY_CODE_MAX_FAILURES };
}

export async function clearPayCodeAttempt(db: Db, attemptId: string): Promise<void> {
  await db.delete(payCodeFailures).where(eq(payCodeFailures.id, attemptId));
}

/** Find and lock the live code a cashier typed. Call `beginPayCodeAttempt` first; this writes nothing. */
export async function claimPayCode(
  tx: DbTx,
  code: string,
  now: Date,
): Promise<{ ok: true; codeId: string; userId: string; fullName: string } | { ok: false; reason: "invalid" }> {
  if (!/^[0-9]{6}$/.test(code)) return { ok: false, reason: "invalid" };
  const [row] = await tx
    .select({ codeId: walletPayCodes.id, userId: walletPayCodes.userId, fullName: users.fullName, isActive: users.isActive })
    .from(walletPayCodes)
    .innerJoin(users, eq(users.id, walletPayCodes.userId))
    .where(and(eq(walletPayCodes.code, code), live(now)))
    .limit(1)
    .for("update", { of: walletPayCodes });
  if (!row || !row.isActive) return { ok: false, reason: "invalid" };
  return { ok: true, codeId: row.codeId, userId: row.userId, fullName: row.fullName };
}

export async function markPayCodeUsed(tx: DbTx, codeId: string, orderId: string | null, now: Date): Promise<void> {
  await tx.update(walletPayCodes).set({ usedAt: now, orderId }).where(eq(walletPayCodes.id, codeId));
}
