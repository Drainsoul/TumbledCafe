"use client";

import Link from "next/link";
import { CircleAlert, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_LINE_QUANTITY, type BagLine } from "@/lib/bag/bag";
import { formatPeso } from "@/lib/money";
import type { CheckoutProblem, Quote } from "@/lib/services/checkout";
import { cn } from "@/lib/utils";

/**
 * The bag with server prices. Each line shows the quoted price (or its problem with a way to fix it),
 * and the totals are the server's, so what's shown is what gets charged.
 */
export function OrderSummary({
  lines,
  quote,
  loading,
  lineProblems,
  onQty,
  onRemove,
  chooseAgain = true,
  title = "Your order",
  embedded = false,
}: {
  lines: BagLine[];
  quote: Quote | null;
  loading: boolean;
  lineProblems: Map<string, CheckoutProblem>;
  onQty: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  /** Offer a link back to the menu to re-pick options. The POS turns it off: leaving would lose the ticket. */
  chooseAgain?: boolean;
  title?: string;
  /** Render without the outer card chrome when nested inside the POS register panel. */
  embedded?: boolean;
}) {
  const quoted = new Map(quote?.lines.map((l) => [l.lineKey, l]));
  return (
    <section
      aria-labelledby={embedded ? undefined : "summary-title"}
      aria-label={embedded ? title : undefined}
      className={cn("flex flex-col gap-3", !embedded && "rounded-lg border border-border bg-card p-5 shadow-card")}
    >
      {!embedded && (
        <h2 id="summary-title" className="font-heading text-2xl">
          {title}
        </h2>
      )}
      <ul className="flex flex-col divide-y divide-border">
        {lines.map((line) => {
          const problem = lineProblems.get(line.key);
          const priced = quoted.get(line.key);
          return (
            <li key={line.key} id={`line-${line.key}`} tabIndex={-1} className="flex flex-col gap-2 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-[1_1_10rem]">
                  <p className="font-extrabold">{line.name}</p>
                  {line.optionSummary && <p className="text-sm text-muted-foreground">{line.optionSummary}</p>}
                </div>
                <div role="group" aria-label={`Quantity of ${line.name}`} className="flex items-center rounded-md border border-input bg-card">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={line.quantity === 1 ? `Remove ${line.name}` : `One less ${line.name}`}
                    onClick={() => onQty(line.key, line.quantity - 1)}
                  >
                    {line.quantity === 1 ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}
                  </Button>
                  <span className="min-w-6 text-center font-extrabold">{line.quantity}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`One more ${line.name}`}
                    disabled={line.quantity >= MAX_LINE_QUANTITY}
                    onClick={() => onQty(line.key, line.quantity + 1)}
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
                <span className={cn("ml-auto w-24 text-right font-extrabold", (loading || !priced) && "text-muted-foreground")}>
                  {priced ? formatPeso(priced.lineTotalCents) : problem ? "—" : "…"}
                </span>
              </div>
              {problem && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-destructive-soft px-3 py-2 text-sm font-semibold text-destructive">
                  <CircleAlert className="size-4 shrink-0" role="img" aria-label="Problem" />
                  <span className="flex-[1_1_12rem]">{problem.message}</span>
                  {chooseAgain && problem.productSlug && (
                    <Link href={`/?item=${problem.productSlug}`} className="inline-flex min-h-11 items-center text-destructive underline underline-offset-2">
                      Choose again<span className="visually-hidden"> for {line.name}</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemove(line.key)}
                    className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-2"
                  >
                    Remove<span className="visually-hidden"> {line.name}</span>
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <dl className="flex flex-col gap-1.5 border-t border-border pt-4" aria-busy={loading}>
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>{quote ? formatPeso(quote.subtotalCents) : "…"}</dd>
        </div>
        {quote && quote.deliveryFeeCents > 0 && (
          <div className="flex justify-between">
            <dt>Delivery fee</dt>
            <dd>{formatPeso(quote.deliveryFeeCents)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between pt-1">
          <dt className="font-bold">Total</dt>
          <dd className="font-heading text-3xl">{quote ? formatPeso(quote.totalCents) : "…"}</dd>
        </div>
      </dl>
    </section>
  );
}
