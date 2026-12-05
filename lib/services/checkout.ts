import { and, count, eq, gte, isNull, lt, ne, notInArray } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import {
  cafeTables,
  orderItems,
  orderStatusEvents,
  orders,
  storeSettings,
  type CafeTable,
  type Fulfillment,
  type OrderItemOption,
  type StoreSettings,
} from "@/lib/db/schema";
import { lineKey, MAX_LINE_QUANTITY } from "@/lib/bag/bag";
import { priceSelection } from "@/lib/catalog/pricing";
import { getProductsForPricing } from "@/lib/services/catalog";
import { newGuestToken, newOrderCode } from "@/lib/orders/codes";
import { isOfferedSlot, isOpenNow } from "@/lib/slots";
import { deductStockForOrder } from "@/lib/services/inventory";
import { ensureStoreSettings, findActiveTableByToken, getStoreSettings } from "@/lib/services/store";
import { chargeWallet, lockWallet } from "@/lib/services/wallet";
import type { CheckoutInput, CheckoutLine } from "@/lib/validation/checkout";
import { ServiceError, violatedConstraintName } from "./errors";

export type CheckoutProblem = {
  /** The bag line this is about (see `lineKey` in lib/bag/bag.ts). */
  lineKey?: string;
  /** For "Choose again": opens the product dialog on the menu. */
  productSlug?: string;
  field?: "deliveryAddress" | "contactPhone" | "pickupSlotAt" | "guestName" | "fulfillment" | "payCode";
  message: string;
};

export type QuotedLine = {
  lineKey: string;
  productId: string;
  productName: string;
  optionIds: string[];
  options: OrderItemOption[];
  optionSummary: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
};

export type Quote = {
  lines: QuotedLine[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  problems: CheckoutProblem[];
};

/**
 * Price a bag from the database without writing anything. Lines that can't be ordered as they are
 * come back as problems (keyed by the bag line) and are left out of the totals; nothing is re-chosen
 * or quietly changed for the customer.
 */
export async function quoteOrder(
  db: Db | DbTx,
  lines: CheckoutLine[],
  fulfillment: Fulfillment,
  settings: Pick<StoreSettings, "deliveryFeeCents">,
): Promise<Quote> {
  const merged = new Map<string, CheckoutLine>();
  for (const line of lines) {
    const key = lineKey(line.productId, line.optionIds);
    const existing = merged.get(key);
    merged.set(key, existing ? { ...existing, quantity: Math.min(MAX_LINE_QUANTITY, existing.quantity + line.quantity) } : line);
  }

  const products = await getProductsForPricing(db, [...merged.values()].map((l) => l.productId));
  const quoted: QuotedLine[] = [];
  const problems: CheckoutProblem[] = [];
  // Stock left after the lines above, so lines sharing an ingredient are checked together.
  const left = new Map<string, number>();

  for (const [key, line] of merged) {
    const product = products.get(line.productId);
    if (!product || product.isArchived) {
      problems.push({ lineKey: key, message: `${product?.name ?? "This item"} is no longer on the menu.` });
      continue;
    }
    if (!product.isOrderable) {
      problems.push({ lineKey: key, productSlug: product.slug, message: `${product.name} is sold out right now.` });
      continue;
    }
    const priced = priceSelection(product.priceCents, product.optionGroups, line.optionIds);
    if (!priced.ok) {
      problems.push({ lineKey: key, productSlug: product.slug, message: priced.error });
      continue;
    }
    if (product.ingredients.length) {
      const canMake = Math.min(
        ...product.ingredients.map((i) => Math.floor((left.get(i.itemId) ?? i.qtyOnHand) / i.qtyPerUnit)),
      );
      if (canMake < line.quantity) {
        const message = canMake === 0 ? `${product.name} is sold out right now.` : `Only ${canMake} ${product.name} left. Lower the quantity.`;
        problems.push({ lineKey: key, productSlug: product.slug, message });
        continue;
      }
      for (const i of product.ingredients) left.set(i.itemId, (left.get(i.itemId) ?? i.qtyOnHand) - i.qtyPerUnit * line.quantity);
    }
    const chosen = new Set(line.optionIds);
    const options = product.optionGroups.flatMap((g) =>
      g.options.filter((o) => chosen.has(o.id)).map((o) => ({ name: o.name, priceDeltaCents: o.priceDeltaCents })),
    );
    quoted.push({
      lineKey: key,
      productId: product.id,
      productName: product.name,
      optionIds: line.optionIds,
      options,
      optionSummary: priced.summary,
      unitPriceCents: priced.unitPriceCents,
      quantity: line.quantity,
      lineTotalCents: priced.unitPriceCents * line.quantity,
    });
  }

  const subtotalCents = quoted.reduce((sum, l) => sum + l.lineTotalCents, 0);
  const deliveryFeeCents = fulfillment === "delivery" ? settings.deliveryFeeCents : 0;
  return { lines: quoted, subtotalCents, deliveryFeeCents, totalCents: subtotalCents + deliveryFeeCents, problems };
}

// --- Placing orders -----------------------------------------------------------------------------

/** Who is ordering: a signed-in account, or null for a guest at a table. */
export type Actor = { id: string; fullName: string } | null;

export type PlaceOrderResult =
  | { ok: true; order: { id: string; code: string; guestToken: string | null } }
  | { ok: false; problems: CheckoutProblem[]; quote?: Quote };

const MESSAGES = {
  replay: "Something went wrong. Reload checkout and try again.",
  login: "Log in to order for delivery or pickup.",
  table: "Scan the QR code on your table to order in-store.",
  guestName: "Tell us your name for the call-out.",
  closed: "We're closed right now. You can still book a pickup time.",
  slot: "That pickup time is no longer available. Choose another.",
  guestCap: "This table already has orders waiting for payment. Please pay at the counter first.",
  priceChanged: "Prices changed since you opened checkout. Check the new total and place your order again.",
} as const;

const MAX_OPEN_GUEST_ORDERS_PER_TABLE = 3;

const fail = (problem: CheckoutProblem, quote?: Quote): PlaceOrderResult => ({
  ok: false,
  problems: [problem],
  ...(quote ? { quote } : {}),
});

/** Live pickup orders per slot (key: the slot's getTime()) for slots in [from, to). Cancelled orders don't count. */
export async function takenSlotCounts(db: Db | DbTx, from: Date, to: Date): Promise<Map<number, number>> {
  const rows = await db
    .select({ at: orders.pickupSlotAt, n: count() })
    .from(orders)
    .where(and(gte(orders.pickupSlotAt, from), lt(orders.pickupSlotAt, to), ne(orders.status, "cancelled")))
    .groupBy(orders.pickupSlotAt);
  return new Map(rows.flatMap((r) => (r.at ? [[r.at.getTime(), r.n] as const] : [])));
}

/** An earlier checkout submit with the same request id: return it only to the same account, or to a guest for a guest order. */
async function findReplay(db: Db, clientRequestId: string, actor: Actor): Promise<PlaceOrderResult | null> {
  const [row] = await db
    .select({ id: orders.id, code: orders.code, guestToken: orders.guestToken, customerId: orders.customerId, placedById: orders.placedById })
    .from(orders)
    .where(eq(orders.clientRequestId, clientRequestId))
    .limit(1);
  if (!row) return null;
  // POS orders are never replayed through checkout: their request ids belong to the cashier.
  const sameActor = row.placedById === null && (actor ? row.customerId === actor.id : row.customerId === null);
  return sameActor ? { ok: true, order: { id: row.id, code: row.code, guestToken: row.guestToken } } : fail({ message: MESSAGES.replay });
}

async function openGuestOrdersAtTable(tx: DbTx, tableId: string): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(orders)
    .where(
      and(
        eq(orders.tableId, tableId),
        isNull(orders.customerId),
        eq(orders.paymentStatus, "unpaid"),
        notInArray(orders.status, ["served", "picked_up", "cancelled"]),
      ),
    );
  return row.n;
}

/** Insert the order row in a savepoint, so a clash on the short code can retry without aborting the order. */
export async function insertOrderRow(tx: DbTx, values: Omit<typeof orders.$inferInsert, "code">, nextCode: () => string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = nextCode();
    try {
      return await tx.transaction(async (savepoint) => {
        const [row] = await savepoint.insert(orders).values({ ...values, code }).returning({ id: orders.id, code: orders.code });
        return row;
      });
    } catch (error) {
      if (violatedConstraintName(error) === "orders_code_unique") continue;
      throw error;
    }
  }
  throw new Error("Couldn't find a free order code after 5 tries.");
}

/**
 * Turn a checkout into an order in one transaction: re-price from the database, check the slot,
 * charge the wallet and deduct stock. Lock order is settings → table → user → inventory items; M5's cancel
 * must take them in the same order. Expected failures come back as `problems` and write nothing.
 * A retried submit (same clientRequestId) returns the first order instead of charging again.
 */
export async function placeOrder(
  db: Db,
  input: CheckoutInput,
  actor: Actor,
  now: Date,
  deps: { newOrderCode?: () => string } = {},
): Promise<PlaceOrderResult> {
  const replay = await findReplay(db, input.clientRequestId, actor);
  if (replay) return replay;

  const inStore = input.fulfillment === "table" || input.fulfillment === "counter";
  if (!actor && !inStore) return fail({ field: "fulfillment", message: MESSAGES.login });
  let table: CafeTable | null = null;
  if (inStore) {
    table = input.tableToken ? await findActiveTableByToken(db, input.tableToken) : null;
    if (!table) return fail({ field: "fulfillment", message: MESSAGES.table });
  }
  if (!actor && !input.guestName) return fail({ field: "guestName", message: MESSAGES.guestName });

  const settings = await getStoreSettings(db);
  const slotAt = input.fulfillment === "scheduled_pickup" && input.pickupSlotAt ? new Date(input.pickupSlotAt) : null;
  if (input.fulfillment === "scheduled_pickup" && !slotAt) return fail({ field: "pickupSlotAt", message: MESSAGES.slot });
  if (!slotAt && !isOpenNow(settings, now)) return fail({ field: "fulfillment", message: MESSAGES.closed });

  try {
    return await db.transaction(async (tx): Promise<PlaceOrderResult> => {
      // Read the settings this order is judged by inside the transaction, with the row locked:
      // pickups take an update lock so two people can't both take a slot's last place; other
      // orders take a share lock so a settings change (closing, a new fee) can't slip in between.
      await ensureStoreSettings(tx);
      await tx
        .select({ id: storeSettings.id })
        .from(storeSettings)
        .where(eq(storeSettings.id, 1))
        .for(slotAt ? "update" : "share");
      const current = await getStoreSettings(tx);
      if (slotAt) {
        const taken = await takenSlotCounts(tx, slotAt, new Date(slotAt.getTime() + 1));
        if (!isOfferedSlot(current, now, taken, slotAt)) return fail({ field: "pickupSlotAt", message: MESSAGES.slot });
      } else if (!isOpenNow(current, now)) {
        return fail({ field: "fulfillment", message: MESSAGES.closed });
      }
      if (!actor && table) {
        // Lock the table row so two guests ordering at once can't both slip under the cap.
        await tx.select({ id: cafeTables.id }).from(cafeTables).where(eq(cafeTables.id, table.id)).for("update");
        if ((await openGuestOrdersAtTable(tx, table.id)) >= MAX_OPEN_GUEST_ORDERS_PER_TABLE) {
          return fail({ message: MESSAGES.guestCap });
        }
      }

      // Lock the payer's wallet before inserting anything that references the account.
      if (actor) await lockWallet(tx, actor.id);

      const quote = await quoteOrder(tx, input.lines, input.fulfillment, current);
      if (quote.problems.length) return { ok: false, problems: quote.problems, quote };
      if (quote.totalCents !== input.expectedTotalCents) return fail({ message: MESSAGES.priceChanged }, quote);

      const guestToken = actor ? null : newGuestToken();
      const delivery = input.fulfillment === "delivery";
      const order = await insertOrderRow(
        tx,
        {
          customerId: actor?.id ?? null,
          guestName: actor ? null : input.guestName,
          guestToken,
          channel: inStore ? "qr" : "online",
          fulfillment: input.fulfillment,
          tableId: table?.id ?? null,
          pickupSlotAt: slotAt,
          deliveryAddress: delivery ? input.deliveryAddress : null,
          contactPhone: delivery ? input.contactPhone : null,
          notes: input.notes ?? null,
          subtotalCents: quote.subtotalCents,
          deliveryFeeCents: quote.deliveryFeeCents,
          totalCents: quote.totalCents,
          paymentMethod: actor ? "wallet" : "cash",
          paymentStatus: actor ? "paid" : "unpaid",
          clientRequestId: input.clientRequestId,
        },
        deps.newOrderCode ?? newOrderCode,
      );
      await tx.insert(orderItems).values(
        quote.lines.map((l) => ({
          orderId: order.id,
          productId: l.productId,
          productName: l.productName,
          unitPriceCents: l.unitPriceCents,
          options: l.options,
          optionSummary: l.optionSummary,
          quantity: l.quantity,
          lineTotalCents: l.lineTotalCents,
        })),
      );
      await tx.insert(orderStatusEvents).values({ orderId: order.id, status: "placed", byUserId: actor?.id ?? null });
      if (actor) await chargeWallet(tx, actor.id, quote.totalCents, order.id, `Order ${order.code}`);
      await deductStockForOrder(
        tx,
        order.id,
        quote.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        actor?.id ?? null,
      );
      return { ok: true, order: { id: order.id, code: order.code, guestToken } };
    });
  } catch (error) {
    if (error instanceof ServiceError && (error.code === "INSUFFICIENT_FUNDS" || error.code === "OUT_OF_STOCK")) {
      return fail({ message: error.message });
    }
    // A concurrent submit with the same request id won the race: hand back its order.
    if (violatedConstraintName(error) === "orders_client_request_unique") {
      const winner = await findReplay(db, input.clientRequestId, actor);
      if (winner) return winner;
    }
    throw error;
  }
}
