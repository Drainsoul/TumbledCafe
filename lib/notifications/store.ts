"use client";

import { useSyncExternalStore } from "react";
import type { NotificationKind } from "@/lib/db/schema";

/** A notification as the summary endpoint returns it (dates as ISO strings). */
export type NotificationItem = {
  id: string;
  orderCode: string | null;
  kind: NotificationKind;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

export type NotificationState = { signedIn: boolean; unread: number; latest: NotificationItem[] };

const EMPTY: NotificationState = { signedIn: false, unread: 0, latest: [] };
let state = EMPTY;
const listeners = new Set<() => void>();

/**
 * The page's one copy of the signed-in person's notification summary. NotificationSync fills it
 * (one fetch, one live subscription); the bell and the notifications page read it.
 */
export const notificationStore = {
  get: () => state,
  set(next: Partial<NotificationState>) {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  },
  reset() {
    state = EMPTY;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useNotifications(): NotificationState {
  return useSyncExternalStore(notificationStore.subscribe, notificationStore.get, () => EMPTY);
}
