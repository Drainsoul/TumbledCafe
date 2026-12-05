import type { ReactNode } from "react";
import Link from "next/link";
import { Bike, Check, CircleX, Wallet, Banknote } from "lucide-react";
import type { Fulfillment, OrderStatus } from "@/lib/db/schema";
import { formatPeso } from "@/lib/money";
import { deliveryLine } from "@/lib/orders/status";
import { pickupLabel } from "@/lib/slots";
import type { OrderView } from "@/lib/services/orders";
import { STORE } from "@/lib/store";
import { cn } from "@/lib/utils";

const STEPS: Record<Fulfillment, { status: OrderStatus; label: string }[]> = {
  delivery: [
    { status: "placed", label: "Placed" },
    { status: "preparing", label: "Preparing" },
    { status: "ready", label: "Ready" },
    { status: "out_for_delivery", label: "On the way" },
    { status: "delivered", label: "Delivered" },
  ],
  scheduled_pickup: [
    { status: "placed", label: "Placed" },
    { status: "preparing", label: "Preparing" },
    { status: "ready", label: "Ready for pickup" },
    { status: "picked_up", label: "Picked up" },
  ],
  table: [
    { status: "placed", label: "Placed" },
    { status: "preparing", label: "Preparing" },
    { status: "ready", label: "Ready" },
    { status: "served", label: "Served" },
  ],
  counter: [
    { status: "placed", label: "Placed" },
    { status: "preparing", label: "Preparing" },
    { status: "ready", label: "Ready at the counter" },
    { status: "picked_up", label: "Picked up" },
  ],
};

const placedAt = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: STORE.timeZone });

function fulfillmentLine(order: OrderView, now: Date): string {
  switch (order.fulfillment) {
    case "delivery":
      return `Delivery to ${order.deliveryAddress ?? "your address"}`;
    case "scheduled_pickup":
      return order.pickupSlotAt ? `Pickup at ${pickupLabel(order.pickupSlotAt, now, STORE.timeZone)}` : "Pickup";
    case "table":
      return `Brought to Table ${order.tableNumber ?? ""}`.trim();
    case "counter":
      return "Pick up at the counter";
  }
}

/** One order: the big code for call-outs, where it is in its journey, what's in it and how it's paid. */
export function OrderDetail({ order, guest = false, now, live }: { order: OrderView; guest?: boolean; now: Date; live?: ReactNode }) {
  const steps = STEPS[order.fulfillment];
  const reached = steps.findIndex((s) => s.status === order.status);
  const cancelled = order.status === "cancelled";
  const unpaidCash = !cancelled && order.paymentMethod === "cash" && order.paymentStatus === "unpaid";
  const riderLine = order.fulfillment === "delivery" ? deliveryLine(order, STORE.timeZone) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <section className="flex flex-col gap-1 rounded-lg bg-hero p-6 text-hero-foreground" aria-labelledby="order-code">
        <p className="text-sm font-bold">{guest ? "Show this code at the counter" : "Order"}</p>
        <p id="order-code" className="font-heading text-5xl tracking-wide">
          {order.code}
        </p>
        <p className="text-sm">
          {guest && order.guestName ? `For ${order.guestName} · ` : ""}
          Placed <time dateTime={order.createdAt.toISOString()}>{placedAt.format(order.createdAt)}</time>
        </p>
      </section>

      {unpaidCash && (
        <p className="flex items-center gap-2 rounded-lg border-2 border-warning bg-warning-soft px-4 py-3 font-bold text-warning">
          <Banknote className="size-5 shrink-0" aria-hidden="true" />
          Pay {formatPeso(order.totalCents)} in cash at the counter.
        </p>
      )}

      <section aria-labelledby="status-title" className="rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id="status-title" className="font-heading text-2xl">
          Status
        </h2>
        {cancelled ? (
          <div className="mt-3 flex flex-col gap-1">
            <p className="flex items-center gap-2 font-bold text-destructive">
              <CircleX className="size-5" aria-hidden="true" />
              Cancelled{order.cancelReason ? ` · ${order.cancelReason}` : ""}
            </p>
            {order.paymentStatus === "refunded" &&
              (order.paymentMethod === "wallet" ? (
                <p className="text-sm">
                  {formatPeso(order.totalCents)} refunded to your{" "}
                  <Link href="/wallet" className="font-bold">
                    wallet
                  </Link>
                  .
                </p>
              ) : (
                <p className="text-sm">{formatPeso(order.totalCents)} was handed back in cash.</p>
              ))}
          </div>
        ) : (
          <ol className="mt-4 flex flex-col gap-3 sm:flex-row sm:gap-2">
            {steps.map((step, i) => {
              const done = i <= reached;
              const current = i === reached;
              return (
                <li key={step.status} aria-current={current ? "step" : undefined} className="flex flex-1 items-center gap-2 sm:flex-col sm:items-start">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full border-2",
                      done ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-muted-foreground",
                    )}
                  >
                    {done ? <Check className="size-4" aria-hidden="true" /> : <span className="text-sm font-bold">{i + 1}</span>}
                  </span>
                  <span className={cn("text-sm", current ? "font-extrabold" : done ? "font-semibold" : "text-muted-foreground")}>
                    {step.label}
                    <span className="visually-hidden">{done ? (current ? " (current)" : " (done)") : " (not yet)"}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {riderLine && (
          <p className="mt-4 flex items-center gap-2 font-bold">
            <Bike className="size-5 text-primary" aria-hidden="true" />
            {riderLine}
          </p>
        )}
        {!cancelled && <p className="mt-4 text-sm text-muted-foreground">This page updates by itself.</p>}
        {live && <div className="mt-4 flex flex-wrap gap-2 empty:hidden">{live}</div>}
      </section>

      <section aria-labelledby="items-title" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id="items-title" className="font-heading text-2xl">
          Items
        </h2>
        <ul className="flex flex-col divide-y divide-border">
          {order.items.map((item, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="font-bold">
                  {item.quantity} × {item.productName}
                </p>
                {item.optionSummary && <p className="text-sm text-muted-foreground">{item.optionSummary}</p>}
              </div>
              <span className="font-bold">{formatPeso(item.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-1.5 border-t border-border pt-3">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatPeso(order.subtotalCents)}</dd>
          </div>
          {order.deliveryFeeCents > 0 && (
            <div className="flex justify-between">
              <dt>Delivery fee</dt>
              <dd>{formatPeso(order.deliveryFeeCents)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <dt className="font-bold">Total</dt>
            <dd className="font-heading text-2xl">{formatPeso(order.totalCents)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="details-title" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id="details-title" className="font-heading text-2xl">
          Details
        </h2>
        <p>{fulfillmentLine(order, now)}</p>
        {order.contactPhone && <p className="text-sm text-muted-foreground">Contact: {order.contactPhone}</p>}
        {order.notes && <p className="text-sm text-muted-foreground">Notes: {order.notes}</p>}
        <p className="flex items-center gap-2 text-sm font-semibold">
          {order.paymentMethod === "wallet" ? (
            <>
              <Wallet className="size-4 text-primary" aria-hidden="true" />
              {order.paymentStatus === "refunded" ? "Refunded to your wallet" : "Paid from your wallet"}
            </>
          ) : (
            <>
              <Banknote className="size-4 text-primary" aria-hidden="true" />
              {order.paymentStatus === "paid" ? "Paid in cash" : "Cash at the counter, not paid yet"}
            </>
          )}
        </p>
      </section>
    </div>
  );
}
