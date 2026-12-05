"use client";

import { memo } from "react";
import { Banknote, LoaderCircle, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { KitchenOrder } from "@/lib/orders/lanes";
import { formatPeso } from "@/lib/money";
import { STORE } from "@/lib/store";

export type CardAction = "advance" | "collect" | "markPaid" | "cancel";

const clock = new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit", timeZone: STORE.timeZone });

function fulfillmentChip(order: KitchenOrder): string {
  switch (order.fulfillment) {
    case "table":
      return order.tableNumber ? `Table ${order.tableNumber}` : "Table";
    case "counter":
      return "Counter";
    case "delivery":
      return "Delivery";
    case "scheduled_pickup":
      return order.pickupSlotAt ? `Pickup ${clock.format(new Date(order.pickupSlotAt))}` : "Pickup";
  }
}

function age(createdAt: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** What the big button does for this card, or a status line when this person can't move it. */
function primary(order: KitchenOrder, canHandOver: boolean): { action: CardAction; label: string } | { note: string } {
  const unpaidCash = order.paymentMethod === "cash" && order.paymentStatus === "unpaid";
  if (order.status === "placed") return { action: "advance", label: "Start" };
  if (order.status === "preparing") return { action: "advance", label: "Ready" };
  if (order.fulfillment === "delivery") return { note: order.riderName ? `${order.riderName} is picking up` : "Waiting for a rider" };
  if (!canHandOver) return { note: "Waiting for handover" };
  if (unpaidCash) return { action: "collect", label: `Collect ${formatPeso(order.totalCents)} and hand over` };
  return { action: "advance", label: "Hand over" };
}

/** One order on the kitchen board. Memoised: a refresh only re-renders cards whose data changed. */
export const OrderCard = memo(function OrderCard({
  order,
  now,
  canHandOver,
  busy,
  onAction,
}: {
  order: KitchenOrder;
  now: number;
  canHandOver: boolean;
  busy: boolean;
  onAction: (order: KitchenOrder, action: CardAction) => void;
}) {
  const main = primary(order, canHandOver);
  const unpaidCash = order.paymentMethod === "cash" && order.paymentStatus === "unpaid";
  const headingId = `order-${order.id}`;

  return (
    <article aria-labelledby={headingId} className="kitchen-card flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 id={headingId} className="text-2xl font-extrabold tabular-nums tracking-wide">
          {order.code}
        </h3>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-sm font-bold text-secondary-foreground">{fulfillmentChip(order)}</span>
        <span className="ml-auto text-sm font-semibold tabular-nums text-muted-foreground">
          <time dateTime={order.createdAt}>{age(order.createdAt, now)}</time>
        </span>
      </header>

      <p className="font-bold">{order.displayName}</p>

      <ul className="flex flex-col gap-1.5 text-[15px]">
        {order.items.map((item, i) => (
          <li key={i}>
            <span className="font-extrabold tabular-nums">{item.quantity}×</span> {item.name}
            {item.optionSummary && <span className="block text-sm text-muted-foreground">{item.optionSummary}</span>}
          </li>
        ))}
      </ul>

      {order.notes && (
        <p className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          <MessageSquareText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-bold">Note: </span>
            {order.notes}
          </span>
        </p>
      )}

      {unpaidCash && (
        <p className="flex items-center gap-2 text-sm font-bold text-warning">
          <Banknote className="size-4 shrink-0" aria-hidden="true" />
          Unpaid · {formatPeso(order.totalCents)} cash
        </p>
      )}

      {"action" in main ? (
        <Button size="lg" className="w-full" disabled={busy} aria-busy={busy} onClick={() => onAction(order, main.action)}>
          {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {main.label}
        </Button>
      ) : (
        <p className="rounded-full bg-muted px-4 py-3 text-center text-sm font-bold text-muted-foreground">{main.note}</p>
      )}

      <div className="flex flex-wrap gap-2">
        {canHandOver && unpaidCash && order.status !== "ready" && (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction(order, "markPaid")}>
            <Banknote aria-hidden="true" />
            Mark paid
          </Button>
        )}
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => onAction(order, "cancel")}>
          Cancel order
        </Button>
      </div>
    </article>
  );
});
