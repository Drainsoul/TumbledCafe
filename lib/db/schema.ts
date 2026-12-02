import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { ROLES } from "../auth/roles";

export const userRole = pgEnum("user_role", ROLES);

export const walletTxType = pgEnum("wallet_tx_type", ["signup_credit", "topup", "payment", "refund"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    role: userRole("role").notNull().default("customer"),
    isActive: boolean("is_active").notNull().default(true),
    /** Fake test money in centavos. Changed only inside a transaction that also writes wallet_transactions. */
    walletBalanceCents: integer("wallet_balance_cents").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("users_email_lower_unique").on(sql`lower(${t.email})`),
    index("users_role_idx").on(t.role),
    check("users_wallet_nonnegative", sql`${t.walletBalanceCents} >= 0`),
  ],
);

export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Positive = money in, negative = money out. */
    amountCents: integer("amount_cents").notNull(),
    type: walletTxType("type").notNull(),
    balanceAfterCents: integer("balance_after_cents").notNull(),
    /** Set for payments and refunds once orders exist (M4). */
    orderId: uuid("order_id"),
    note: text("note"),
    /** Who made the change: null for system actions such as the sign-up credit. */
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("wallet_tx_user_created_idx").on(t.userId, t.createdAt),
    check("wallet_tx_amount_nonzero", sql`${t.amountCents} <> 0`),
  ],
);

export type User = typeof users.$inferSelect;
export type WalletTransaction = typeof walletTransactions.$inferSelect;
