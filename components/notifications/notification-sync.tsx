"use client";

import { notificationHref } from "@/lib/notifications/href";
import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { notificationStore, type NotificationItem } from "@/lib/notifications/store";
import { newSince, type SeenMark } from "@/lib/notifications/seen";
import { channels, events } from "@/lib/realtime/channels";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";

const POLL_MS = 10_000;
const LIVE_EVENTS = [events.notification, events.orderUpdated] as const;
const SEEN_KEY = "tumbled.seen-notification.v1";

function readSeen(): SeenMark | null {
  try {
    const raw = sessionStorage.getItem(SEEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as SeenMark) : null;
    return parsed && typeof parsed.id === "string" && typeof parsed.createdAt === "string" ? parsed : null;
  } catch {
    return null;
  }
}

function writeSeen(mark: SeenMark | null) {
  try {
    if (mark) sessionStorage.setItem(SEEN_KEY, JSON.stringify(mark));
  } catch {
    // Storage blocked: toasts may repeat in a new tab, nothing worse.
  }
}

/**
 * Keeps the notification summary fresh for the whole page (Pusher event, or a 10 s poll without
 * it) and toasts what's new. The information in each toast stays on /notifications and the order
 * page, so a missed toast loses nothing (modern-web-guidance persistent-toast-notifications).
 */
export function NotificationSync({ userId }: { userId: string }) {
  const router = useRouter();

  const refetch = useCallback(async () => {
    const response = await fetch("/api/notifications/summary", { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as { unread: number; latest: NotificationItem[] };
    notificationStore.set({ signedIn: true, unread: data.unread, latest: data.latest });

    const { fresh, seen } = newSince(data.latest, readSeen());
    writeSeen(seen);
    for (const n of fresh) {
      const href = notificationHref(n);
      const view = href ? { label: "View", onClick: () => router.push(href) } : undefined;
      toast(n.title, { description: n.body, action: view, duration: n.title === "Your order is ready" ? Infinity : undefined });
      if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
        new Notification(n.title, { body: n.body, tag: n.id });
      }
    }
  }, [router]);

  useEffect(() => {
    notificationStore.set({ signedIn: true });
    void refetch().catch(() => {});
    return () => notificationStore.reset();
  }, [refetch]);

  useLiveRefresh({ channel: channels.user(userId), events: LIVE_EVENTS, refetch, pollMs: POLL_MS });
  return null;
}
