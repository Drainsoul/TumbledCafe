import { eq } from "drizzle-orm";
import type { DbTx } from "@/lib/db";
import { users, walletTransactions } from "@/lib/db/schema";
import { ServiceError } from "./errors";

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
  const [user] = await tx
    .select({ balance: users.walletBalanceCents })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user || user.balance < amountCents) throw new ServiceError("INSUFFICIENT_FUNDS", "Not enough in your wallet.");
  if (amountCents === 0) return { balanceAfterCents: user.balance };
  const balanceAfterCents = user.balance - amountCents;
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
