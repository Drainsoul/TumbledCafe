import { and, asc, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { inventoryItems, orderItems, orders, stockMovements, type StockUnit } from "@/lib/db/schema";
import { daysOf, rangeBounds, type ReportRange } from "@/lib/reports/range";
import { STORE } from "@/lib/store";

export type DaySales = { day: string; orders: number; salesCents: number; deliveryFeeCents: number };
export type TopProduct = { productId: string; name: string; quantity: number; revenueCents: number };
export type StockUse = { itemId: string; name: string; unit: StockUnit; used: number; wasted: number; restocked: number };

/** A sale: placed in the range, not cancelled, and paid (wallet at checkout, or cash marked paid). */
function counted(range: ReportRange) {
  const { start, end } = rangeBounds(range, STORE.timeZone);
  return and(gte(orders.createdAt, start), lt(orders.createdAt, end), ne(orders.status, "cancelled"), eq(orders.paymentStatus, "paid"));
}

/**
 * Store-time calendar day of an order, as "YYYY-MM-DD". Never the UTC date. The zone is inlined as a
 * literal (it's a code constant, never input): as a bound parameter, the SELECT and GROUP BY copies
 * would be different expressions to Postgres.
 */
const TZ_LITERAL = sql.raw(`'${STORE.timeZone.replace(/'/g, "")}'`);
const orderDay = sql<string>`to_char((${orders.createdAt} AT TIME ZONE ${TZ_LITERAL})::date, 'YYYY-MM-DD')`;

/** Orders, sales and delivery fees per store-time day, every day in the range included. */
export async function salesByDay(db: Db, range: ReportRange): Promise<DaySales[]> {
  const rows = await db
    .select({
      day: orderDay,
      orders: sql<number>`count(*)::int`,
      salesCents: sql<string>`coalesce(sum(${orders.totalCents}), 0)::bigint`,
      deliveryFeeCents: sql<string>`coalesce(sum(${orders.deliveryFeeCents}), 0)::bigint`,
    })
    .from(orders)
    .where(counted(range))
    .groupBy(orderDay);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return daysOf(range).map((day) => {
    const r = byDay.get(day);
    return { day, orders: Number(r?.orders ?? 0), salesCents: Number(r?.salesCents ?? 0), deliveryFeeCents: Number(r?.deliveryFeeCents ?? 0) };
  });
}

/** Best sellers among the counted orders, by quantity, then revenue. */
export async function topProducts(db: Db, range: ReportRange, limit = 10): Promise<TopProduct[]> {
  const quantity = sql<string>`sum(${orderItems.quantity})::bigint`;
  const revenue = sql<string>`sum(${orderItems.lineTotalCents})::bigint`;
  const name = sql<string>`max(${orderItems.productName})`;
  const rows = await db
    .select({ productId: orderItems.productId, name, quantity, revenueCents: revenue })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(counted(range))
    .groupBy(orderItems.productId)
    .orderBy(desc(quantity), desc(revenue), asc(name))
    .limit(limit);
  return rows.map((r) => ({ ...r, quantity: Number(r.quantity), revenueCents: Number(r.revenueCents) }));
}

/** Per storeroom item: used by orders (net of stock put back by cancellations), wasted and restocked. */
export async function stockUsage(db: Db, range: ReportRange): Promise<StockUse[]> {
  const { start, end } = rangeBounds(range, STORE.timeZone);
  const sumFor = (reason: string) => sql<string>`coalesce(sum(${stockMovements.delta}) filter (where ${stockMovements.reason} = ${reason}), 0)::bigint`;
  const rows = await db
    .select({
      itemId: inventoryItems.id,
      name: inventoryItems.name,
      unit: inventoryItems.unit,
      order: sumFor("order"),
      cancel: sumFor("cancel"),
      waste: sumFor("waste"),
      restock: sumFor("restock"),
    })
    .from(stockMovements)
    .innerJoin(inventoryItems, eq(inventoryItems.id, stockMovements.itemId))
    .where(and(gte(stockMovements.createdAt, start), lt(stockMovements.createdAt, end)))
    .groupBy(inventoryItems.id)
    .orderBy(asc(inventoryItems.name));
  return rows
    .map((r) => ({
      itemId: r.itemId,
      name: r.name,
      unit: r.unit,
      // "+ 0" turns a negated zero (-0) into 0, so tables never show "-0".
      used: -(Number(r.order) + Number(r.cancel)) + 0,
      wasted: -Number(r.waste) + 0,
      restocked: Number(r.restock),
    }))
    .sort((a, b) => b.used - a.used);
}
