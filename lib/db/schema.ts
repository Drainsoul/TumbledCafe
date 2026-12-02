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

// ---------------------------------------------------------------------------------------------
// Catalog (M2)

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    /** False once deleted: categories are soft-deleted so archived products keep a valid parent. */
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("categories_slug_unique").on(t.slug)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    priceCents: integer("price_cents").notNull(),
    /** R2 object key, e.g. products/<uuid>.webp */
    imageKey: text("image_key"),
    isAvailable: boolean("is_available").notNull().default(true),
    /** Archived products leave the menu but stay in the database for past orders. */
    isArchived: boolean("is_archived").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("products_slug_unique").on(t.slug),
    index("products_category_sort_idx").on(t.categoryId, t.sortOrder),
    check("products_price_nonnegative", sql`${t.priceCents} >= 0`),
  ],
);

export const optionGroups = pgTable(
  "option_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** 1/1 = pick one (required), 0/1 = pick one (optional), 0/N = pick up to N. */
    minSelect: integer("min_select").notNull().default(0),
    maxSelect: integer("max_select").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    index("option_groups_product_idx").on(t.productId),
    check("option_groups_min_nonnegative", sql`${t.minSelect} >= 0`),
    check("option_groups_max_positive", sql`${t.maxSelect} >= 1`),
    check("option_groups_min_le_max", sql`${t.minSelect} <= ${t.maxSelect}`),
  ],
);

export const options = pgTable(
  "options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => optionGroups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    priceDeltaCents: integer("price_delta_cents").notNull().default(0),
    isDefault: boolean("is_default").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    index("options_group_idx").on(t.groupId),
    check("options_price_delta_nonnegative", sql`${t.priceDeltaCents} >= 0`),
  ],
);

export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type OptionGroup = typeof optionGroups.$inferSelect;
export type ProductOption = typeof options.$inferSelect;
