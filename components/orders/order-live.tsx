"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OrderStatus } from "@/lib/db/schema";
import { STATUS_LABELS } from "@/lib/orders/status";
import { events } from "@/lib/realtime/channels";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { CancelOrderButton, type CancelTarget } from "./cancel-order-button";

const POLL_MS = 10_000;
const LIVE_EVENTS = [events.orderUpdated] as const;

/**
 * Keeps an order page current (Pusher event, or a 10 s poll without Pusher) by re-rendering it on
 * the server, and offers the cancel button while that's allowed. Refreshes pause while the cancel
 * dialog is open. Guests get a toast when the status changes; signed-in customers get theirs from
 * their notifications instead.
 */
export function OrderLive({
  channel,
  status,
  guest,
  cancel,
}: {
  channel: string;
  status: OrderStatus;
  guest: boolean;
  cancel: { target: CancelTarget; totalCents: number; paidFromWallet: boolean } | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [dialogOpen, setDialogOpen] = useState(false);
  useLiveRefresh({
    channel,
    events: LIVE_EVENTS,
    refetch: async () => startTransition(() => router.refresh()),
    pollMs: POLL_MS,
    paused: dialogOpen,
  });

  const previous = useRef(status);
  useEffect(() => {
    if (guest && previous.current !== status && status !== "cancelled") {
      toast(`Your order is now: ${STATUS_LABELS[status]}`, { duration: status === "ready" ? Infinity : undefined });
    }
    previous.current = status;
  }, [guest, status]);

  if (!cancel) return null;
  return <CancelOrderButton {...cancel} open={dialogOpen} onOpenChange={setDialogOpen} />;
}
