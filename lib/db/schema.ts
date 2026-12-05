import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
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
    /** Set for payments and refunds. */
    orderId: uuid("order_id").references((): AnyPgColumn => orders.id, { onDelete: "restrict" }),
    note: text("note"),
    /** Who made the change: null for system actions such as the sign-up credit. */
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    /** Idempotency key for owner top-ups: a retried form submit credits once. */
    clientRequestId: uuid("client_request_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_tx_client_request_unique").on(t.clientRequestId).where(sql`${t.clientRequestId} IS NOT NULL`),
    index("wallet_tx_user_created_idx").on(t.userId, t.createdAt),
    index("wallet_tx_order_idx").on(t.orderId),
    check("wallet_tx_amount_nonzero", sql`${t.amountCents} <> 0`),
    /** Backstop: an order is refunded at most once, however cancels race. */
    uniqueIndex("wallet_tx_one_refund_per_order").on(t.orderId).where(sql`${t.type} = 'refund'`),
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

// ---------------------------------------------------------------------------------------------
// Inventory (M3)

export const stockUnit = pgEnum("stock_unit", ["g", "ml", "pc"]);

export const stockReason = pgEnum("stock_reason", ["restock", "order", "cancel", "adjust", "waste"]);

export const inventoryItems = pgTable(
  "inventory_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    unit: stockUnit("unit").notNull(),
    /** Whole base units. Changed only inside a transaction that also writes stock_movements. */
    qtyOnHand: integer("qty_on_hand").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(0),
    /** Archived items leave the stock list but stay for past movements. */
    isArchived: boolean("is_archived").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("inventory_items_name_active_unique")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.isArchived} = false`),
    check("inventory_items_qty_nonnegative", sql`${t.qtyOnHand} >= 0`),
    check("inventory_items_threshold_nonnegative", sql`${t.lowStockThreshold} >= 0`),
  ],
);

export const productIngredients = pgTable(
  "product_ingredients",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "restrict" }),
    qtyPerUnit: integer("qty_per_unit").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.itemId] }),
    index("product_ingredients_item_idx").on(t.itemId),
    check("product_ingredients_qty_positive", sql`${t.qtyPerUnit} > 0`),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "restrict" }),
    /** Positive = stock in, negative = stock out. */
    delta: integer("delta").notNull(),
    reason: stockReason("reason").notNull(),
    qtyAfter: integer("qty_after").notNull(),
    note: text("note"),
    /** Set for order and cancel movements. */
    orderId: uuid("order_id").references((): AnyPgColumn => orders.id, { onDelete: "restrict" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("stock_movements_item_created_idx").on(t.itemId, t.createdAt),
    index("stock_movements_order_idx").on(t.orderId),
    check("stock_movements_delta_nonzero", sql`${t.delta} <> 0`),
    // Backstop against a double deduct or double restore of the same order.
    uniqueIndex("stock_movements_order_once").on(t.orderId, t.itemId).where(sql`${t.reason} = 'order'`),
    uniqueIndex("stock_movements_cancel_once").on(t.orderId, t.itemId).where(sql`${t.reason} = 'cancel'`),
  ],
);

export type InventoryItem = typeof inventoryItems.$inferSelect;
export type ProductIngredient = typeof productIngredients.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type StockUnit = (typeof stockUnit.enumValues)[number];
export type StockReason = (typeof stockReason.enumValues)[number];

// ---------------------------------------------------------------------------------------------
// Store, tables and orders (M4)

export const orderChannel = pgEnum("order_channel", ["online", "qr", "pos"]);
export const fulfillment = pgEnum("fulfillment", ["delivery", "scheduled_pickup", "table", "counter"]);
export const paymentMethod = pgEnum("payment_method", ["wallet", "cash"]);
export const paymentStatus = pgEnum("payment_status", ["unpaid", "paid", "refunded"]);
export const orderStatus = pgEnum("order_status", [
  "placed",
  "preparing",
  "ready",
  "out_for_delivery",
  "delivered",
  "picked_up",
  "served",
  "cancelled",
]);

/** Opening hours for one weekday in store time ("HH:MM"), or null when closed all day. */
export type DayHours = { open: string; close: string } | null;

/** The single row of store settings (id is always 1). Edited in Admin from M7. */
export const storeSettings = pgTable(
  "store_settings",
  {
    id: integer("id").primaryKey(),
    timezone: text("timezone").notNull().default("Asia/Manila"),
    /** Seven entries, indexed by weekday: 0 = Sunday. */
    hours: jsonb("hours").$type<DayHours[]>().notNull(),
    slotMinutes: integer("slot_minutes").notNull().default(15),
    prepLeadMinutes: integer("prep_lead_minutes").notNull().default(30),
    daysAhead: integer("days_ahead").notNull().default(2),
    maxOrdersPerSlot: integer("max_orders_per_slot").notNull().default(10),
    deliveryFeeCents: integer("delivery_fee_cents").notNull().default(4900),
    isAcceptingOrders: boolean("is_accepting_orders").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("store_settings_single_row", sql`${t.id} = 1`),
    check("store_settings_slot_positive", sql`${t.slotMinutes} > 0`),
    check("store_settings_fee_nonnegative", sql`${t.deliveryFeeCents} >= 0`),
    check("store_settings_prep_nonnegative", sql`${t.prepLeadMinutes} >= 0`),
    check("store_settings_days_ahead_range", sql`${t.daysAhead} BETWEEN 1 AND 7`),
    check("store_settings_max_per_slot_positive", sql`${t.maxOrdersPerSlot} >= 1`),
  ],
);

export const cafeTables = pgTable(
  "cafe_tables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").notNull(),
    /** Secret part of the table's QR link: /t/<qrToken>. */
    qrToken: text("qr_token").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("cafe_tables_number_unique").on(t.number),
    uniqueIndex("cafe_tables_qr_token_unique").on(t.qrToken),
    check("cafe_tables_number_positive", sql`${t.number} > 0`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    customerId: uuid("customer_id").references(() => users.id, { onDelete: "restrict" }),
    guestName: text("guest_name"),
    /** Private tracking token for guest orders only (/track/<guestToken>). */
    guestToken: text("guest_token"),
    channel: orderChannel("channel").notNull(),
    fulfillment: fulfillment("fulfillment").notNull(),
    tableId: uuid("table_id").references(() => cafeTables.id, { onDelete: "restrict" }),
    pickupSlotAt: timestamp("pickup_slot_at", { withTimezone: true }),
    deliveryAddress: text("delivery_address"),
    contactPhone: text("contact_phone"),
    notes: text("notes"),
    deliveryFeeCents: integer("delivery_fee_cents").notNull().default(0),
    subtotalCents: integer("subtotal_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    paymentMethod: paymentMethod("payment_method").notNull(),
    paymentStatus: paymentStatus("payment_status").notNull(),
    status: orderStatus("status").notNull().default("placed"),
    riderId: uuid("rider_id").references(() => users.id, { onDelete: "set null" }),
    /** When the current rider claimed this delivery; cleared when they release it. */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    /** The staff member who rang it up at the POS (null for online and QR orders). */
    placedById: uuid("placed_by_id").references(() => users.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paidById: uuid("paid_by_id").references(() => users.id, { onDelete: "set null" }),
    cancelReason: text("cancel_reason"),
    cancelledById: uuid("cancelled_by_id").references(() => users.id, { onDelete: "set null" }),
    /** Idempotency key from the checkout page: a retried submit returns the same order. */
    clientRequestId: uuid("client_request_id").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("orders_code_unique").on(t.code),
    uniqueIndex("orders_guest_token_unique").on(t.guestToken),
    uniqueIndex("orders_client_request_unique").on(t.clientRequestId),
    index("orders_customer_created_idx").on(t.customerId, t.createdAt),
    index("orders_pickup_slot_idx").on(t.pickupSlotAt).where(sql`${t.pickupSlotAt} IS NOT NULL`),
    index("orders_active_idx").on(t.createdAt).where(sql`${t.status} IN ('placed', 'preparing', 'ready')`),
    index("orders_rider_active_idx").on(t.riderId).where(sql`${t.status} IN ('ready', 'out_for_delivery')`),
    check("orders_rider_only_delivery", sql`${t.riderId} IS NULL OR ${t.fulfillment} = 'delivery'`),
    check(
      "orders_customer_or_guest",
      sql`${t.customerId} IS NOT NULL OR (${t.guestName} IS NOT NULL AND ${t.guestToken} IS NOT NULL)`,
    ),
    check(
      "orders_amounts_nonnegative",
      sql`${t.subtotalCents} >= 0 AND ${t.deliveryFeeCents} >= 0 AND ${t.totalCents} >= 0`,
    ),
    check("orders_total_matches", sql`${t.totalCents} = ${t.subtotalCents} + ${t.deliveryFeeCents}`),
  ],
);

/** What a line was sold as: kept even if the product or its options change later. */
export type OrderItemOption = { name: string; priceDeltaCents: number };

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    options: jsonb("options").$type<OrderItemOption[]>().notNull(),
    optionSummary: text("option_summary").notNull().default(""),
    quantity: integer("quantity").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    check("order_items_quantity_range", sql`${t.quantity} BETWEEN 1 AND 20`),
    check("order_items_line_total", sql`${t.lineTotalCents} = ${t.unitPriceCents} * ${t.quantity}`),
  ],
);

export const orderStatusEvents = pgTable(
  "order_status_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: orderStatus("status").notNull(),
    byUserId: uuid("by_user_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_status_events_order_idx").on(t.orderId, t.createdAt)],
);

export type StoreSettings = typeof storeSettings.$inferSelect;
export type CafeTable = typeof cafeTables.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type Fulfillment = (typeof fulfillment.enumValues)[number];

// ---------------------------------------------------------------------------------------------
// Operations (M5): notifications and in-store wallet pay codes

export const NOTIFICATION_KINDS = ["status", "paid", "cancelled", "wallet"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind").$type<NotificationKind>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
    index("notifications_unread_idx").on(t.userId).where(sql`${t.readAt} IS NULL`),
    check("notifications_kind_valid", sql`${t.kind} IN ('status', 'paid', 'cancelled', 'wallet')`),
  ],
);

/** A short-lived code a customer reads out so a cashier can charge their wallet at the POS. */
export const walletPayCodes = pgTable(
  "wallet_pay_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_pay_codes_live_code_unique").on(t.code).where(sql`${t.usedAt} IS NULL`),
    index("wallet_pay_codes_user_idx").on(t.userId),
    check("wallet_pay_codes_code_format", sql`${t.code} ~ '^[0-9]{6}$'`),
  ],
);

/** Wrong pay codes typed at the POS, per cashier, for the brute-force lockout. */
export const payCodeFailures = pgTable(
  "pay_code_failures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pay_code_failures_staff_created_idx").on(t.staffId, t.createdAt)],
);

export type Notification = typeof notifications.$inferSelect;
export type WalletPayCode = typeof walletPayCodes.$inferSelect;

// ---------------------------------------------------------------------------------------------
// Shifts (M7b): a schedule only. Shifts never change what anyone can do in the app.

export const staffShifts = pgTable(
  "staff_shifts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("staff_shifts_user_start_idx").on(t.userId, t.startsAt),
    index("staff_shifts_start_idx").on(t.startsAt),
    check("staff_shifts_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
    check("staff_shifts_max_16h", sql`${t.endsAt} - ${t.startsAt} <= interval '16 hours'`),
  ],
);

export type StaffShift = typeof staffShifts.$inferSelect;
