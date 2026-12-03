"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { publishNewOrder } from "@/lib/realtime/order-events";
import { placeOrder, quoteOrder, type CheckoutProblem, type Quote } from "@/lib/services/checkout";
import { getStoreSettings } from "@/lib/services/store";
import { FULFILLMENTS, MAX_ORDER_LINES, checkoutInputSchema, checkoutLineSchema } from "@/lib/validation/checkout";

const PROBLEM_FIELDS = new Set<string>(["deliveryAddress", "contactPhone", "pickupSlotAt", "guestName", "fulfillment"]);

const quoteInputSchema = z.object({
  lines: z.array(checkoutLineSchema).max(MAX_ORDER_LINES),
  fulfillment: z.enum(FULFILLMENTS),
});

const emptyQuote = (problems: CheckoutProblem[]): Quote => ({ lines: [], subtotalCents: 0, deliveryFeeCents: 0, totalCents: 0, problems });

/** Server-side prices for what's in the bag. The checkout page shows these totals, never its own. */
export async function quoteCheckoutAction(input: unknown): Promise<Quote> {
  const parsed = quoteInputSchema.safeParse(input);
  if (!parsed.success) return emptyQuote([{ message: "Your bag couldn't be read. Reload the page and try again." }]);
  const db = getDb();
  return quoteOrder(db, parsed.data.lines, parsed.data.fulfillment, await getStoreSettings(db));
}

function toProblems(error: z.ZodError): CheckoutProblem[] {
  const seen = new Set<string>();
  const problems: CheckoutProblem[] = [];
  for (const issue of error.issues) {
    const first = issue.path[0];
    const field = typeof first === "string" && PROBLEM_FIELDS.has(first) ? (first as CheckoutProblem["field"]) : undefined;
    const key = `${field ?? ""}|${issue.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    problems.push(field ? { field, message: issue.message } : { message: issue.message });
  }
  return problems;
}

/**
 * Place the order. The buyer is whoever the session says (a guest when signed out or deactivated);
 * the request can only say what to order and how to get it. On success this redirects, so it only
 * ever returns problems.
 */
export async function placeOrderAction(input: unknown): Promise<{ ok: false; problems: CheckoutProblem[]; quote?: Quote }> {
  const parsed = checkoutInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problems: toProblems(parsed.error) };

  const user = await getCurrentUser();
  const result = await placeOrder(getDb(), parsed.data, user ? { id: user.id, fullName: user.fullName } : null, new Date());
  if (!result.ok) return result;

  updateTag("menu");
  // Before redirect(), which throws.
  await publishNewOrder();
  const { code, guestToken } = result.order;
  redirect(guestToken ? `/track/${guestToken}?placed=1` : `/orders/${code}?placed=1`);
}
