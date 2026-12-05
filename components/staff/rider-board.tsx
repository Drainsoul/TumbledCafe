"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { claimDeliveryAction, markDeliveredAction, pickUpDeliveryAction, releaseDeliveryAction } from "@/app/(site)/staff/rider/actions";
import { staffCancelAction, type ActionResult } from "@/app/(site)/staff/actions";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { CancelOrderDialog } from "@/components/staff/cancel-order-dialog";
import { LiveStatus } from "@/components/staff/live-status";
import { RiderCard, type RiderAction, type RiderCardRole } from "@/components/staff/rider-card";
import { channels, events } from "@/lib/realtime/channels";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import type { RiderBoard as RiderBoardData, RiderCard as RiderCardData } from "@/lib/services/riders";
import { applyRiderPending, type RiderMove } from "@/lib/staff/rider-pending";

const POLL_MS = 5_000;
const TICK_MS = 30_000;
const LIVE_EVENTS = [events.queueChanged] as const;
const OFFLINE = "Couldn't reach the server. Check the connection and try again.";

const RUN: Record<Exclude<RiderAction, "cancel">, (input: { orderId: string }) => Promise<ActionResult>> = {
  claim: claimDeliveryAction,
  release: releaseDeliveryAction,
  pickUp: pickUpDeliveryAction,
  deliver: markDeliveredAction,
};

const DONE: Record<Exclude<RiderAction, "cancel">, (code: string) => string> = {
  claim: (code) => `${code} is yours.`,
  release: (code) => `${code} is back in Ready to claim.`,
  pickUp: (code) => `${code} is on the way.`,
  deliver: (code) => `${code} delivered.`,
};

/** The live rider screen: deliveries in hand, ready deliveries to claim, and (management) everyone else's. */
export function RiderBoard({ initial }: { initial: RiderBoardData }) {
  const [board, setBoard] = useState(initial);
  const [pending, setPending] = useState<Map<string, RiderMove>>(() => new Map());
  const [now, setNow] = useState(() => Date.parse(initial.now));
  const [confirming, setConfirming] = useState<RiderCardData | null>(null);
  const [cancelling, setCancelling] = useState<RiderCardData | null>(null);
  // Bumped whenever a tap settles: a fetch that started before then may predate the change, so it's dropped.
  const epoch = useRef(0);
  const uid = useId();
  // Where keyboard focus goes after a tap moved or removed the card that held it.
  const focusAfter = useRef<string | null>(null);

  const refetch = useCallback(async () => {
    const startedAt = epoch.current;
    const response = await fetch("/api/staff/riders", { cache: "no-store" });
    if (!response.ok) throw new Error(`Deliveries refresh failed: ${response.status}`);
    const data = (await response.json()) as RiderBoardData;
    if (startedAt !== epoch.current) return;
    setBoard(data);
    setNow(Date.now());
  }, []);

  const dialogOpen = confirming !== null || cancelling !== null;
  const { mode } = useLiveRefresh({ channel: channels.riders, events: LIVE_EVENTS, refetch, pollMs: POLL_MS, paused: dialogOpen });
  const trigger = useRef(refetch);
  useEffect(() => {
    trigger.current = refetch;
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const view = useMemo(() => applyRiderPending(board, pending, board.viewer.id), [board, pending]);

  useEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    const el = document.getElementById(target);
    if (!el) return;
    focusAfter.current = null;
    el.focus();
  }, [view]);

  /** Run an action optimistically: show the move at once, then confirm with a refetch or roll back. */
  const mutate = useCallback(async (card: RiderCardData, move: RiderMove, run: () => Promise<ActionResult>) => {
    setPending((p) => new Map(p).set(card.id, move));
    let result: ActionResult;
    try {
      result = await run();
    } catch {
      result = { ok: false, message: OFFLINE };
    }
    epoch.current += 1;
    if (result.ok) setBoard((b) => applyRiderPending(b, new Map([[card.id, move]]), b.viewer.id));
    else toast.error(result.message);
    setPending((p) => {
      const next = new Map(p);
      next.delete(card.id);
      return next;
    });
    void trigger.current().catch(() => {});
    return result;
  }, []);

  const runMove = useCallback(
    async (card: RiderCardData, action: Exclude<RiderAction, "cancel">) => {
      const cardId = `delivery-card-${card.id}`;
      // Follow the card as it moves (or returns, if refused); a delivered card is gone, so go to the list.
      if (action !== "deliver") focusAfter.current = cardId;
      const result = await mutate(card, action, () => RUN[action]({ orderId: card.id }));
      focusAfter.current = result.ok ? (action === "deliver" ? `${uid}-mine` : cardId) : action === "deliver" ? null : cardId;
      if (result.ok) toast.success(DONE[action](card.code));
      return result;
    },
    [mutate, uid],
  );

  const onAction = useCallback(
    (card: RiderCardData, action: RiderAction) => {
      if (action === "cancel") setCancelling(card);
      else if (action === "deliver") setConfirming(card);
      else void runMove(card, action);
    },
    [runMove],
  );

  const confirmDelivered = useCallback(async () => {
    if (!confirming) return;
    const card = confirming;
    setConfirming(null);
    await runMove(card, "deliver");
  }, [confirming, runMove]);

  const confirmCancel = useCallback(
    async (card: RiderCardData, reason: string) => {
      const result = await mutate(card, "cancel", () => staffCancelAction({ orderId: card.id, reason }));
      if (!result.ok) return result.message;
      focusAfter.current = `${uid}-mine`;
      setCancelling(null);
      toast.success(`${card.code} cancelled.`);
      return null;
    },
    [mutate, uid],
  );

  const list = (cards: RiderCardData[], role: RiderCardRole, empty: string) =>
    cards.length === 0 ? (
      <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
    ) : (
      cards.map((card) => (
        <RiderCard key={card.id} card={card} role={role} now={now} canManage={board.viewer.canManage} busy={pending.has(card.id)} onAction={onAction} />
      ))
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LiveStatus mode={mode} pollSeconds={POLL_MS / 1000} />
        <p className="text-sm text-muted-foreground">
          {view.mine.length} in hand · {view.claimable.length} ready to claim
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby={`${uid}-mine`} className="flex flex-col gap-3 rounded-lg bg-muted p-3">
          <h2 id={`${uid}-mine`} tabIndex={-1} className="rounded-full text-lg font-extrabold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            My deliveries <span className="text-muted-foreground tabular-nums">({view.mine.length})</span>
          </h2>
          {list(view.mine, "mine", "No deliveries in hand.")}
        </section>

        <section aria-labelledby={`${uid}-claimable`} className="flex flex-col gap-3 rounded-lg bg-muted p-3">
          <h2 id={`${uid}-claimable`} className="text-lg font-extrabold">
            Ready to claim <span className="text-muted-foreground tabular-nums">({view.claimable.length})</span>
          </h2>
          {list(view.claimable, "claimable", "Nothing waiting. New ready deliveries show up here.")}
        </section>
      </div>

      {board.viewer.canManage && (
        <details className="rider-others group rounded-lg bg-muted p-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full px-2 text-lg font-extrabold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <ChevronRight className="size-5 shrink-0 group-open:rotate-90 motion-safe:transition-transform motion-safe:duration-200" aria-hidden="true" />
            Others&apos; deliveries <span className="text-muted-foreground tabular-nums">({view.others.length})</span>
          </summary>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">{list(view.others, "others", "No other rider has a delivery.")}</div>
        </details>
      )}

      <ModalDialog open={confirming !== null} onClose={() => setConfirming(null)} labelledBy={`${uid}-confirm-title`} describedBy={`${uid}-confirm-desc`}>
        {confirming && (
          <div className="flex flex-col gap-4 p-6">
            <h2 id={`${uid}-confirm-title`} className="font-heading text-3xl">
              Mark {confirming.code} delivered?
            </h2>
            <p id={`${uid}-confirm-desc`} className="text-[15px]">
              This tells {confirming.displayName} it&apos;s done.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
                Not yet
              </Button>
              <Button type="button" onClick={() => void confirmDelivered()}>
                Mark delivered
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

      <CancelOrderDialog order={cancelling} canHandleCash={board.viewer.canManage} onClose={() => setCancelling(null)} onConfirm={confirmCancel} />
    </div>
  );
}
