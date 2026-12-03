"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth/authorize";
import { CASH_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { publishNewOrder, publishOrderChange } from "@/lib/realtime/order-events";
import { quoteOrder, type CheckoutProblem, type Quote } from "@/lib/services/checkout";
import { placePosOrder, type PosResult } from "@/lib/services/pos";
import { getStoreSettings } from "@/lib/services/store";
import { MAX_ORDER_LINES, checkoutLineSchema } from "@/lib/validation/checkout";
import { POS_FULFILLMENTS, posInputSchema } from "@/lib/validation/pos";

export type PosActionResult = Exclude<PosResult, { ok: true }> | Omit<Extract<PosResult, { ok: true }>, "change">;

const quoteSchema = z.object({ lines: z.array(checkoutLineSchema).max(MAX_ORDER_LINES), fulfillment: z.enum(POS_FULFILLMENTS) });
const emptyQuote = (message: string): Quote => ({ lines: [], subtotalCents: 0, deliveryFeeCents: 0, totalCents: 0, problems: [{ message }] });

const PROBLEM_FIELDS = new Set<string>(["name", "payCode", "tableId", "fulfillment"]);

/** Server prices for the ticket. The POS shows these, never its own sums. */
export async function quotePosAction(input: unknown): Promise<Quote> {
  const auth = await authorizeAction(CASH_ROLES);
  if (!auth.user) return emptyQuote(auth.denied);
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return emptyQuote("The ticket couldn't be read.");
  const db = getDb();
  return quoteOrder(db, parsed.data.lines, parsed.data.fulfillment, await getStoreSettings(db));
}

function toProblems(error: z.ZodError): CheckoutProblem[] {
  return error.issues.map((issue) => {
    const first = issue.path[0];
    const field = typeof first === "string" && PROBLEM_FIELDS.has(first) ? first : undefined;
    // The POS form shows name and table problems by its own field names.
    return field ? ({ field, message: issue.message } as CheckoutProblem) : { message: issue.message };
  });
}

/** Charge the sale. The cashier is whoever the session says; the request only says what and how. */
export async function placePosAction(input: unknown): Promise<PosActionResult> {
  const auth = await authorizeAction(CASH_ROLES);
  if (!auth.user) return { ok: false, problems: [{ message: auth.denied }] };
  const parsed = posInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problems: toProblems(parsed.error) };

  const result = await placePosOrder(getDb(), parsed.data, { id: auth.user.id, role: auth.user.role }, new Date());
  if (!result.ok) return result;
  updateTag("menu");
  await (result.change.notified ? publishOrderChange(result.change) : publishNewOrder());
  return { ok: true, order: result.order, paidBy: result.paidBy };
}
