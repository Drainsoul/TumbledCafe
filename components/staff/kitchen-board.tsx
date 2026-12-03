"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { advanceOrderAction, collectAndHandOverAction, markPaidAction, staffCancelAction, type ActionResult } from "@/app/(site)/staff/actions";
import { CancelOrderDialog } from "@/components/staff/cancel-order-dialog";
import { LiveStatus } from "@/components/staff/live-status";
import { OrderCard, type CardAction } from "@/components/staff/order-card";
import { LANES, assignLanes, type KitchenOrder, type Lane } from "@/lib/orders/lanes";
import { nextStatus } from "@/lib/orders/status";
import { channels, events } from "@/lib/realtime/channels";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { applyPending, type Pending } from "@/lib/staff/pending";
import { cn } from "@/lib/utils";

const POLL_MS = 5_000;
const TICK_MS = 30_000;
const LIVE_EVENTS = [events.queueChanged] as const;

const LANE_COPY: Record<Lane, { title: string; empty: string }> = {
  later: { title: "Later", empty: "No pickups booked for later." },
  new: { title: "New", empty: "Nothing new right now." },
  preparing: { title: "Preparing", empty: "Nothing on the go." },
  ready: { title: "Ready", empty: "Nothing waiting." },
};

type QueueResponse = { now: string; orders: KitchenOrder[]; viewer: { canHandOver: boolean } };

/** The live kitchen board: lanes of orders, one tap to move each on. */
export function KitchenBoard({ initial }: { initial: QueueResponse }) {
  const [orders, setOrders] = useState(initial.orders);
  const [canHandOver, setCanHandOver] = useState(initial.viewer.canHandOver);
  const [pending, setPending] = useState<Pending>(() => new Map());
  const [now, setNow] = useState(() => Date.parse(initial.now));
  const [activeLane, setActiveLane] = useState<Lane>("new");
  const [cancelling, setCancelling] = useState<KitchenOrder | null>(null);
  // Bumped whenever a tap settles: a fetch that started before then may predate the change, so it's dropped.
  const epoch = useRef(0);

  const refetch = useCallback(async () => {
    const startedAt = epoch.current;
    const response = await fetch("/api/staff/queue", { cache: "no-store" });
    if (!response.ok) throw new Error(`Queue refresh failed: ${response.status}`);
    const data = (await response.json()) as QueueResponse;
    if (startedAt !== epoch.current) return;
    setOrders(data.orders);
    setCanHandOver(data.viewer.canHandOver);
    setNow(Date.now());
  }, []);

  const { mode } = useLiveRefresh({ channel: channels.kitchen, events: LIVE_EVENTS, refetch, pollMs: POLL_MS, paused: cancelling !== null });
  const trigger = useRef(refetch);
  useEffect(() => {
    trigger.current = refetch;
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const lanes = useMemo(() => assignLanes(applyPending(orders, pending), new Date(now)), [orders, pending, now]);

  /** Run an action optimistically: show the move at once, then confirm or roll back. */
  const mutate = useCallback(
    async (order: KitchenOrder, move: { status: KitchenOrder["status"] } | { removed: true }, run: () => Promise<ActionResult>) => {
      setPending((p) => new Map(p).set(order.id, move));
      let result: ActionResult;
      try {
        result = await run();
      } catch {
        result = { ok: false, message: "Couldn't reach the server. Check the connection and try again." };
      }
      epoch.current += 1;
      if (result.ok) {
        setOrders((list) =>
          "removed" in move ? list.filter((o) => o.id !== order.id) : list.map((o) => (o.id === order.id ? { ...o, status: move.status } : o)),
        );
      } else {
        toast.error(result.message);
      }
      setPending((p) => {
        const next = new Map(p);
        next.delete(order.id);
        return next;
      });
      void trigger.current().catch(() => {});
      return result;
    },
    [],
  );

  const onAction = useCallback(
    (order: KitchenOrder, action: CardAction) => {
      if (action === "cancel") {
        setCancelling(order);
        return;
      }
      if (action === "markPaid") {
        void mutate(order, { status: order.status }, () => markPaidAction({ orderId: order.id })).then((r) => {
          if (r.ok) setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, paymentStatus: "paid" } : o)));
        });
        return;
      }
      if (action === "collect") {
        void mutate(order, { removed: true }, () => collectAndHandOverAction({ orderId: order.id }));
        return;
      }
      const to = nextStatus(order.fulfillment, order.status);
      if (!to) return;
      const move = to === "preparing" || to === "ready" ? { status: to } : ({ removed: true } as const);
      void mutate(order, move, () => advanceOrderAction({ orderId: order.id, from: order.status }));
    },
    [mutate],
  );

  const confirmCancel = useCallback(
    async (order: KitchenOrder, reason: string) => {
      const result = await mutate(order, { removed: true }, () => staffCancelAction({ orderId: order.id, reason }));
      if (result.ok) {
        setCancelling(null);
        toast.success(`${order.code} cancelled.`);
        return null;
      }
      return result.message;
    },
    [mutate],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LiveStatus mode={mode} pollSeconds={POLL_MS / 1000} />
        <p className="text-sm text-muted-foreground">
          {lanes.new.length} new · {lanes.preparing.length} preparing · {lanes.ready.length} ready
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden" role="tablist" aria-label="Lanes">
        {LANES.map((lane) => (
          <button
            key={lane}
            type="button"
            role="tab"
            id={`tab-${lane}`}
            aria-controls={`lane-${lane}`}
            aria-selected={activeLane === lane}
            onClick={() => setActiveLane(lane)}
            className={cn(
              "h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-bold transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              activeLane === lane ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
            )}
          >
            {LANE_COPY[lane].title} · {lanes[lane].length}
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-4">
        {LANES.map((lane) => (
          <section
            key={lane}
            id={`lane-${lane}`}
            aria-labelledby={`lane-title-${lane}`}
            className={cn("kitchen-lane flex-col gap-3 rounded-lg bg-muted p-3 lg:flex", activeLane === lane ? "flex" : "hidden")}
          >
            <h2 id={`lane-title-${lane}`} className="text-lg font-extrabold">
              {LANE_COPY[lane].title} <span className="text-muted-foreground tabular-nums">({lanes[lane].length})</span>
            </h2>
            {lanes[lane].length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{LANE_COPY[lane].empty}</p>
            ) : (
              lanes[lane].map((order) => (
                <OrderCard key={order.id} order={order} now={now} canHandOver={canHandOver} busy={pending.has(order.id)} onAction={onAction} />
              ))
            )}
          </section>
        ))}
      </div>

      <CancelOrderDialog order={cancelling} canHandleCash={canHandOver} onClose={() => setCancelling(null)} onConfirm={confirmCancel} />
    </div>
  );
}
