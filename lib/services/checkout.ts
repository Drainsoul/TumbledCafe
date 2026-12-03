import type { Db, DbTx } from "@/lib/db";
import type { Fulfillment, OrderItemOption, StoreSettings } from "@/lib/db/schema";
import { lineKey, MAX_LINE_QUANTITY } from "@/lib/bag/bag";
import { priceSelection } from "@/lib/catalog/pricing";
import { getProductsForPricing } from "@/lib/services/catalog";
import type { CheckoutLine } from "@/lib/validation/checkout";

export type CheckoutProblem = {
  /** The bag line this is about (see `lineKey` in lib/bag/bag.ts). */
  lineKey?: string;
  /** For "Choose again": opens the product dialog on the menu. */
  productSlug?: string;
  field?: "deliveryAddress" | "contactPhone" | "pickupSlotAt" | "guestName" | "fulfillment";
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
