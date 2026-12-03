import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { orders, users, walletTransactions } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { Role } from "@/lib/auth/roles";
import { SIGNUP_CREDIT_CENTS } from "@/lib/money";
import { ServiceError, isUniqueViolation } from "./errors";

export type PublicUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  walletBalanceCents: number;
};

const publicColumns = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  role: users.role,
  isActive: users.isActive,
  walletBalanceCents: users.walletBalanceCents,
};

const byEmail = (email: string) => eq(sql`lower(${users.email})`, email.trim().toLowerCase());

/**
 * Create an account. Customers start with the ₱10,000 test credit, written to the wallet ledger
 * in the same transaction. Staff accounts start at ₱0.
 */
export async function createUser(
  db: Db,
  input: { email: string; password: string; fullName: string; role?: Role; createdBy?: string | null },
): Promise<PublicUser> {
  const role = input.role ?? "customer";
  const email = input.email.trim().toLowerCase();
  const credit = role === "customer" ? SIGNUP_CREDIT_CENTS : 0;
  const passwordHash = await hashPassword(input.password);

  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email, passwordHash, fullName: input.fullName.trim(), role, walletBalanceCents: credit })
        .returning(publicColumns);
      if (credit > 0) {
        await tx.insert(walletTransactions).values({
          userId: user.id,
          amountCents: credit,
          type: "signup_credit",
          balanceAfterCents: credit,
          note: "Test money for trying the store",
          createdBy: input.createdBy ?? null,
        });
      }
      return user;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ServiceError("EMAIL_TAKEN", "An account with this email already exists. Try logging in instead.");
    }
    throw error;
  }
}

/** Self sign-up from the website always creates a customer. */
export function registerCustomer(db: Db, input: { email: string; password: string; fullName: string }) {
  return createUser(db, { ...input, role: "customer" });
}

/** Returns the user when the email and password match an active account, otherwise null. */
export async function verifyCredentials(db: Db, email: string, password: string): Promise<PublicUser | null> {
  const [row] = await db
    .select({ ...publicColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(byEmail(email))
    .limit(1);
  const matches = await verifyPassword(password, row?.passwordHash);
  if (!row || !matches || !row.isActive) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    isActive: row.isActive,
    walletBalanceCents: row.walletBalanceCents,
  };
}

export async function findUserById(db: Db, id: string): Promise<PublicUser | null> {
  const [row] = await db.select(publicColumns).from(users).where(eq(users.id, id)).limit(1);
  return row ?? null;
}

export async function findUserByEmail(db: Db, email: string): Promise<PublicUser | null> {
  const [row] = await db.select(publicColumns).from(users).where(byEmail(email)).limit(1);
  return row ?? null;
}

export async function listWalletTransactions(db: Db, userId: string, limit = 50) {
  return db
    .select({
      id: walletTransactions.id,
      amountCents: walletTransactions.amountCents,
      type: walletTransactions.type,
      balanceAfterCents: walletTransactions.balanceAfterCents,
      note: walletTransactions.note,
      createdAt: walletTransactions.createdAt,
      orderCode: orders.code,
    })
    .from(walletTransactions)
    .leftJoin(orders, eq(orders.id, walletTransactions.orderId))
    .where(eq(walletTransactions.userId, userId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(limit);
}
