import { eq } from "drizzle-orm";
import type { DbTx } from "@/lib/db";
import { users, walletTransactions } from "@/lib/db/schema";
import { ServiceError } from "./errors";

/**
 * Lock a wallet for the rest of the caller's transaction. NO KEY UPDATE serializes everyone who
 * changes the balance, but (unlike FOR UPDATE) doesn't clash with the key-share locks that inserting
 * rows referencing the user (orders, status events, stock movements) take, so it can't deadlock with them.
 */
export async function lockWallet(tx: DbTx, userId: string): Promise<number | null> {
  const [user] = await tx
    .select({ balance: users.walletBalanceCents })
    .from(users)
    .where(eq(users.id, userId))
    .for("no key update");
  return user?.balance ?? null;
}

/**
 * Take a payment from a wallet inside the caller's transaction. Locks the user's row first, so two
 * orders can't both spend the same balance; the balance CHECK constraint is the backstop.
 */
export async function chargeWallet(
  tx: DbTx,
  userId: string,
  amountCents: number,
  orderId: string,
  note: string,
): Promise<{ balanceAfterCents: number }> {
  const balance = await lockWallet(tx, userId);
  if (balance === null || balance < amountCents) throw new ServiceError("INSUFFICIENT_FUNDS", "Not enough in your wallet.");
  if (amountCents === 0) return { balanceAfterCents: balance };
  const balanceAfterCents = balance - amountCents;
  await tx.update(users).set({ walletBalanceCents: balanceAfterCents }).where(eq(users.id, userId));
  await tx.insert(walletTransactions).values({
    userId,
    amountCents: -amountCents,
    type: "payment",
    balanceAfterCents,
    orderId,
    note,
    createdBy: userId,
  });
  return { balanceAfterCents };
}
