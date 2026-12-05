"use client";

import { notificationHref } from "@/lib/notifications/href";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/app/(site)/notifications/actions";
import { Button } from "@/components/ui/button";
import { notificationStore, useNotifications, type NotificationItem } from "@/lib/notifications/store";
import { STORE } from "@/lib/store";
import { cn } from "@/lib/utils";

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: STORE.timeZone });

type Permission = NotificationPermission | "unsupported";
const subscribePermission = () => () => {};
const readPermission = (): Permission => ("Notification" in window ? Notification.permission : "unsupported");

/** The notifications list: newest first, unread emphasised; opening one marks it read. */
export function NotificationList({ initial }: { initial: NotificationItem[] }) {
  const router = useRouter();
  const live = useNotifications();
  const [items, setItems] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [permission, setPermission] = useState<Permission | null>(null);
  const serverPermission = useSyncExternalStore(subscribePermission, readPermission, () => "unsupported" as Permission);
  const alerts = permission ?? serverPermission;

  // Newer notifications from the live feed join the list without a reload.
  const known = new Set(items.map((n) => n.id));
  const incoming = live.latest.filter((n) => !known.has(n.id));
  const shown = incoming.length ? [...incoming, ...items] : items;
  const unread = shown.filter((n) => !n.readAt).length;

  function open(n: NotificationItem) {
    if (!n.readAt) {
      setItems((list) => [{ ...n, readAt: new Date().toISOString() }, ...list.filter((x) => x.id !== n.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      void markNotificationReadAction({ id: n.id }).then((r) => r.ok && notificationStore.set({ unread: r.unread }));
    }
    const href = notificationHref(n);
    if (href) router.push(href);
  }

  function markAll() {
    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      if (!result.ok) return void toast.error(result.message);
      const now = new Date().toISOString();
      setItems(shown.map((n) => ({ ...n, readAt: n.readAt ?? now })));
      notificationStore.set({ unread: 0 });
    });
  }

  async function turnOnAlerts() {
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") toast.success("Alerts are on. We'll tell you when an order is ready, even in another tab.");
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={markAll} disabled={pending || unread === 0}>
          <CheckCheck aria-hidden="true" />
          Mark all as read
        </Button>
        {alerts === "default" && (
          <Button variant="secondary" onClick={turnOnAlerts}>
            <BellRing aria-hidden="true" />
            Turn on alerts
          </Button>
        )}
        {alerts === "denied" && <p className="text-sm text-muted-foreground">Alerts are blocked in your browser settings.</p>}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-6 py-12 text-center text-muted-foreground shadow-card">
          Nothing yet. We&apos;ll let you know here when your orders move along.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card shadow-card">
          {shown.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => open(n)}
                className={cn(
                  "flex w-full cursor-pointer flex-col gap-0.5 px-5 py-4 text-left transition-colors duration-200 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                  !n.readAt && "bg-secondary/40",
                )}
              >
                <span className="flex items-center gap-2 font-extrabold">
                  {!n.readAt && <span className="size-2 shrink-0 rounded-full bg-brand-accent" aria-hidden="true" />}
                  {n.title}
                  {!n.readAt && <span className="visually-hidden"> (unread)</span>}
                </span>
                <span className="text-[15px]">{n.body}</span>
                <time dateTime={n.createdAt} className="text-sm text-muted-foreground">
                  {when.format(new Date(n.createdAt))}
                </time>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
