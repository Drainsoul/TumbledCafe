"use client";

import { useEffect, useRef, useState } from "react";
import { getPusherClient } from "./client";
import { createLiveScheduler } from "./live-scheduler";
import { createChannelRegistry } from "./subscriptions";

export type LiveMode = "live" | "polling" | "reconnecting";

/** Pusher is configured at build time; without it every live screen polls. Safe to read during SSR. */
export const PUSHER_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_PUSHER_KEY && process.env.NEXT_PUBLIC_PUSHER_CLUSTER);

// One registry for the page: the bell, the toaster and an order page can share a channel, and
// leaving one must not unsubscribe the others.
const registry = createChannelRegistry(
  (channel) => getPusherClient()?.subscribe(channel),
  (channel) => getPusherClient()?.unsubscribe(channel),
);

/**
 * Keep a screen fresh. With Pusher, `refetch` runs on each listed event and whenever the
 * connection comes back; without it, every `pollMs` while the tab is visible. Always on focus and
 * when the network returns. The database is the source of truth: events only say "refetch now".
 */
export function useLiveRefresh({
  channel,
  events,
  refetch,
  pollMs,
  paused = false,
}: {
  channel: string | null;
  events: readonly string[];
  refetch: () => Promise<void>;
  pollMs: number;
  paused?: boolean;
}): { mode: LiveMode } {
  const live = PUSHER_CONFIGURED && channel !== null;
  const [connected, setConnected] = useState(true);
  const refetchRef = useRef(refetch);
  const pausedRef = useRef(paused);
  useEffect(() => {
    refetchRef.current = refetch;
    pausedRef.current = paused;
  });
  const eventsKey = events.join("|");

  useEffect(() => {
    const scheduler = createLiveScheduler({
      refetch: () => (pausedRef.current ? Promise.resolve() : refetchRef.current()),
      pollMs: live ? null : pollMs,
      setInterval: (fn, ms) => window.setInterval(fn, ms),
      clearInterval: (id) => window.clearInterval(id as number),
      isVisible: () => document.visibilityState === "visible",
    });
    scheduler.start();
    const onVisibility = () => scheduler.onVisibilityChange();
    const onOnline = () => scheduler.trigger();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    let stopLive = () => {};
    const pusher = live ? getPusherClient() : null;
    if (pusher && channel) {
      registry.acquire(channel);
      const subscription = pusher.channel(channel) ?? pusher.subscribe(channel);
      const onEvent = () => scheduler.trigger();
      const names = eventsKey ? eventsKey.split("|") : [];
      for (const name of names) subscription.bind(name, onEvent);
      const onState = ({ current }: { current: string }) => {
        setConnected(current === "connected");
        if (current === "connected") scheduler.trigger();
      };
      pusher.connection.bind("state_change", onState);
      stopLive = () => {
        for (const name of names) subscription.unbind(name, onEvent);
        pusher.connection.unbind("state_change", onState);
        registry.release(channel);
      };
    }

    return () => {
      scheduler.stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      stopLive();
    };
  }, [channel, eventsKey, live, pollMs]);

  return { mode: !live ? "polling" : connected ? "live" : "reconnecting" };
}
