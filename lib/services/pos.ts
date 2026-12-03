import { and, eq } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import { cafeTables, orderItems, orderStatusEvents, orders, users, type Order } from "@/lib/db/schema";
import { newGuestToken, newOrderCode } from "@/lib/orders/codes";
import type { PosInput } from "@/lib/validation/pos";
import { insertOrderRow, quoteOrder, type CheckoutProblem, type Quote } from "./checkout";
import { ServiceError, violatedConstraintName } from "./errors";
import { deductStockForOrder } from "./inventory";
import { changeOf, notifyCustomer, type OrderChange, type Staff } from "./operations";
import { beginPayCodeAttempt, claimPayCode, clearPayCodeAttempt, markPayCodeUsed } from "./pay-codes";
import { getStoreSettings } from "./store";
import { chargeWallet, lockWallet } from "./wallet";

export type PosResult =
  | { ok: true; order: { id: string; code: string }; change: OrderChange; paidBy: { firstName: string } | null }
  | { ok: false; problems: CheckoutProblem[]; quote?: Quote };

export const POS_MESSAGES = {
  replay: "Something went wrong. Start a new sale.",
  table: "That table isn't in use.",
  priceChanged: "Prices changed. Check the new total and charge again.",
  badCode: "That code didn't work. Ask the customer to read it again, or to make a new one.",
  locked: "Too many wrong codes. Wait a few minutes, or take cash.",
  shortWallet: "Not enough in the customer's wallet. Take cash instead.",
  changedAfterSale: (code: string) => `This sale already went through as ${code}. Start a new sale for anything you added.`,
} as const;

const fail = (problem: CheckoutProblem, quote?: Quote): PosResult => ({ ok: false, problems: [problem], ...(quote ? { quote } : {}) });
const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] ?? fullName;

async function success(db: Db | DbTx, order: Order, notified: boolean): Promise<PosResult> {
  let paidBy: { firstName: string } | null = null;
  if (order.customerId) {
    const [payer] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, order.customerId));
    paidBy = payer ? { firstName: firstName(payer.fullName) } : null;
  }
  return { ok: true, order: { id: order.id, code: order.code }, change: changeOf(order, notified), paidBy };
}

/**
 * An earlier POS submit with the same request id: only the cashier who rang it up gets it back, and
 * only for the same total. If the ticket changed after a lost response, say the first sale went
 * through rather than pretend the bigger ticket was charged.
 */
async function findPosReplay(db: Db, input: Pick<PosInput, "clientRequestId" | "expectedTotalCents">, cashier: Staff): Promise<PosResult | null> {
  const [row] = await db.select().from(orders).where(eq(orders.clientRequestId, input.clientRequestId)).limit(1);
  if (!row) return null;
  if (row.placedById !== cashier.id) return fail({ message: POS_MESSAGES.replay });
  if (row.totalCents !== input.expectedTotalCents) return fail({ message: POS_MESSAGES.changedAfterSale(row.code) });
  return success(db, row, false);
}

/**
 * Ring up a counter or table sale, paid now: cash in hand, or a customer's wallet by the pay code
 * they read out. No store-hours check and no guest cap: staff are at the till.
 * Lock order (wallet): pay code row → customer's user row → inventory items.
 */
export async function placePosOrder(
  db: Db,
  input: PosInput,
  cashier: Staff,
  now: Date,
  deps: { newOrderCode?: () => string } = {},
): Promise<PosResult> {
  const replay = await findPosReplay(db, input, cashier);
  if (replay) return replay;

  let tableId: string | null = null;
  if (input.fulfillment === "table") {
    const [table] = await db
      .select({ id: cafeTables.id })
      .from(cafeTables)
      .where(and(eq(cafeTables.id, input.tableId!), eq(cafeTables.isActive, true)));
    if (!table) return fail({ field: "fulfillment", message: POS_MESSAGES.table });
    tableId = table.id;
  }

  const settings = await getStoreSettings(db);
  const wallet = input.payment === "wallet";
  const attempt = wallet ? await beginPayCodeAttempt(db, cashier.id, now) : null;
  if (attempt?.locked) {
    // The count is taken, so the limit still holds; a refused attempt looked nothing up, so it isn't a failure.
    await clearPayCodeAttempt(db, attempt.attemptId);
    return fail({ field: "payCode", message: POS_MESSAGES.locked });
  }
  let wrongCode = false;

  try {
    return await db.transaction(async (tx): Promise<PosResult> => {
      let payer: { codeId: string; userId: string } | null = null;
      if (wallet) {
        const claimed = await claimPayCode(tx, input.payCode!, now);
        if (!claimed.ok) {
          wrongCode = true;
          return fail({ field: "payCode", message: POS_MESSAGES.badCode });
        }
        payer = { codeId: claimed.codeId, userId: claimed.userId };
        await lockWallet(tx, payer.userId);
      }

      const quote = await quoteOrder(tx, input.lines, input.fulfillment, settings);
      if (quote.problems.length) return { ok: false, problems: quote.problems, quote };
      if (quote.totalCents !== input.expectedTotalCents) return fail({ message: POS_MESSAGES.priceChanged }, quote);

      const created = await insertOrderRow(
        tx,
        {
          customerId: payer?.userId ?? null,
          guestName: input.name ?? null,
          guestToken: payer ? null : newGuestToken(),
          channel: "pos",
          fulfillment: input.fulfillment,
          tableId,
          notes: input.notes ?? null,
          subtotalCents: quote.subtotalCents,
          deliveryFeeCents: quote.deliveryFeeCents,
          totalCents: quote.totalCents,
          paymentMethod: payer ? "wallet" : "cash",
          paymentStatus: "paid",
          paidAt: now,
          paidById: cashier.id,
          placedById: cashier.id,
          clientRequestId: input.clientRequestId,
        },
        deps.newOrderCode ?? newOrderCode,
      );
      await tx.insert(orderItems).values(
        quote.lines.map((l) => ({
          orderId: created.id,
          productId: l.productId,
          productName: l.productName,
          unitPriceCents: l.unitPriceCents,
          options: l.options,
          optionSummary: l.optionSummary,
          quantity: l.quantity,
          lineTotalCents: l.lineTotalCents,
        })),
      );
      await tx.insert(orderStatusEvents).values({ orderId: created.id, status: "placed", byUserId: cashier.id });

      const [order] = await tx.select().from(orders).where(eq(orders.id, created.id));
      let notified = false;
      if (payer) {
        await chargeWallet(tx, payer.userId, quote.totalCents, order.id, `Order ${order.code}`);
        await markPayCodeUsed(tx, payer.codeId, order.id, now);
        notified = await notifyCustomer(tx, order, { kind: "paid", code: order.code, amountCents: quote.totalCents });
      }
      await deductStockForOrder(
        tx,
        order.id,
        quote.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        cashier.id,
      );
      return success(tx, order, notified);
    });
  } catch (error) {
    if (error instanceof ServiceError && error.code === "INSUFFICIENT_FUNDS") return fail({ field: "payCode", message: POS_MESSAGES.shortWallet });
    if (error instanceof ServiceError && error.code === "OUT_OF_STOCK") return fail({ message: error.message });
    // A double-tapped Charge with the same request id: hand back the order the first tap made.
    if (violatedConstraintName(error) === "orders_client_request_unique") {
      const winner = await findPosReplay(db, input, cashier);
      if (winner) return winner;
    }
    throw error;
  } finally {
    // A wrong code keeps its attempt record (that's the failure); anything else gives it back.
    if (attempt && !wrongCode) await clearPayCodeAttempt(db, attempt.attemptId);
  }
}
