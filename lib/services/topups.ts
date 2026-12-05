import { and, asc, eq, ilike, or } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { users, walletTransactions } from "@/lib/db/schema";
import type { Role } from "@/lib/auth/roles";
import { formatPeso } from "@/lib/money";
import type { TopUpInput } from "@/lib/validation/topups";
import { isUniqueViolation } from "./errors";
import { addNotification } from "./notifications";
import type { Staff } from "./operations";
import { lockWallet } from "./wallet";

export type AccountHit = { id: string; fullName: string; email: string; role: Role; walletBalanceCents: number };
export type TopUpResult = { ok: true; balanceCents: number; replayed: boolean } | { ok: false; message: string };

export const TOPUP_MESSAGES = {
  owner: "Only the owner can top up wallets.",
  inactive: "That account isn't active.",
  mismatch: "Something went wrong. Refresh and try again.",
} as const;

/** Active accounts whose email or name contains the query (2+ characters), up to 20, by name. */
export async function searchAccounts(db: Db, query: string): Promise<AccountHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  // Escape LIKE wildcards so "%" and "_" in a query match themselves.
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return db
    .select({ id: users.id, fullName: users.fullName, email: users.email, role: users.role, walletBalanceCents: users.walletBalanceCents })
    .from(users)
    .where(and(eq(users.isActive, true), or(ilike(users.email, like), ilike(users.fullName, like))))
    .orderBy(asc(users.fullName))
    .limit(20);
}

async function balance(db: Db, userId: string): Promise<number> {
  const [row] = await db.select({ b: users.walletBalanceCents }).from(users).where(eq(users.id, userId));
  return row?.b ?? 0;
}

/** A request id already used: the same account gets its original result back, any other is refused. */
async function replay(db: Db, input: TopUpInput): Promise<TopUpResult | null> {
  const [row] = await db
    .select({ userId: walletTransactions.userId })
    .from(walletTransactions)
    .where(eq(walletTransactions.clientRequestId, input.clientRequestId));
  if (!row) return null;
  if (row.userId !== input.userId) return { ok: false, message: TOPUP_MESSAGES.mismatch };
  return { ok: true, balanceCents: await balance(db, input.userId), replayed: true };
}

/** Add test credit to an account, with a ledger row and an in-app notification. Owner only. */
export async function topUpWallet(db: Db, input: TopUpInput, actor: Staff): Promise<TopUpResult> {
  if (actor.role !== "owner") return { ok: false, message: TOPUP_MESSAGES.owner };
  const earlier = await replay(db, input);
  if (earlier) return earlier;
  try {
    return await db.transaction(async (tx): Promise<TopUpResult> => {
      const [account] = await tx.select({ isActive: users.isActive }).from(users).where(eq(users.id, input.userId));
      if (!account?.isActive) return { ok: false, message: TOPUP_MESSAGES.inactive };
      const before = (await lockWallet(tx, input.userId)) ?? 0;
      const balanceCents = before + input.amountCents;
      await tx.insert(walletTransactions).values({
        userId: input.userId,
        amountCents: input.amountCents,
        type: "topup",
        balanceAfterCents: balanceCents,
        note: input.note,
        createdBy: actor.id,
        clientRequestId: input.clientRequestId,
      });
      await tx.update(users).set({ walletBalanceCents: balanceCents }).where(eq(users.id, input.userId));
      await addNotification(tx, {
        userId: input.userId,
        orderId: null,
        kind: "wallet",
        title: "Wallet topped up",
        body: `${formatPeso(input.amountCents)} added to your wallet: ${input.note}.`,
      });
      return { ok: true, balanceCents, replayed: false };
    });
  } catch (error) {
    // A concurrent submit with the same id won the race. The violation aborted our whole
    // transaction, so look up the winner from outside it.
    if (!isUniqueViolation(error)) throw error;
    const winner = await replay(db, input);
    if (winner) return winner;
    throw error;
  }
}
