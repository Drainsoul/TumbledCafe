import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, Receipt } from "lucide-react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { requireUserPage } from "@/lib/auth/guards";
import { homeHrefForRole } from "@/lib/auth/nav";
import { isStaff } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import type { Fulfillment, OrderStatus } from "@/lib/db/schema";
import { formatPeso } from "@/lib/money";
import { listOrdersForCustomer } from "@/lib/services/orders";
import { STORE } from "@/lib/store";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders" };

const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  preparing: "Preparing",
  ready: "Ready",
  out_for_delivery: "On the way",
  delivered: "Delivered",
  picked_up: "Picked up",
  served: "Served",
  cancelled: "Cancelled",
};

const FULFILLMENT_LABELS: Record<Fulfillment, string> = {
  delivery: "Delivery",
  scheduled_pickup: "Pickup",
  table: "Table",
  counter: "Counter",
};

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: STORE.timeZone });

export default function OrdersPage() {
  return (
    <PageShell title="Orders">
      <Suspense fallback={<CardSkeleton height={220} />}>
        <OrdersList />
      </Suspense>
    </PageShell>
  );
}

async function OrdersList() {
  const user = await requireUserPage("/orders");
  if (isStaff(user.role)) redirect(homeHrefForRole(user.role));
  const orders = await listOrdersForCustomer(getDb(), user.id);
  if (orders.length === 0) {
    return (
      <section className="flex max-w-xl flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
        <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <Receipt className="size-6" aria-hidden="true" />
        </span>
        <p className="text-lg font-bold">No orders yet</p>
        <p className="text-sm text-muted-foreground">Your current and past orders will show up here.</p>
        <Link href="/" className={cn(buttonVariants(), "mt-2 no-underline")}>
          Browse the menu
        </Link>
      </section>
    );
  }
  return (
    <ul className="flex max-w-2xl flex-col divide-y divide-border rounded-lg border border-border bg-card shadow-card">
      {orders.map((order) => (
        <li key={order.code} className="relative flex items-center gap-4 px-5 py-4 transition-colors duration-200 has-[a:hover]:bg-muted">
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">
              <Link href={`/orders/${order.code}`} className="text-foreground no-underline after:absolute after:inset-0">
                {order.code}
              </Link>
              <span className="ml-2 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-secondary-foreground">
                {STATUS_LABELS[order.status]}
              </span>
            </p>
            <p className="text-sm text-muted-foreground">
              {FULFILLMENT_LABELS[order.fulfillment]} · {order.itemCount} {order.itemCount === 1 ? "item" : "items"} ·{" "}
              <time dateTime={order.createdAt.toISOString()}>{when.format(order.createdAt)}</time>
            </p>
          </div>
          <span className="font-extrabold">{formatPeso(order.totalCents)}</span>
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}
