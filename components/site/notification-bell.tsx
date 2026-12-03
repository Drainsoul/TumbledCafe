"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useNotifications } from "@/lib/notifications/store";
import { cn } from "@/lib/utils";

/** The header bell: a link to /notifications with the unread count; inert for guests. */
export function NotificationBell() {
  const { signedIn, unread } = useNotifications();
  if (!signedIn) {
    return (
      <Button variant="ghost" size="icon" aria-label="Notifications" disabled>
        <Bell aria-hidden="true" />
      </Button>
    );
  }
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <Link href="/notifications" aria-label={label} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative no-underline")}>
      <Bell aria-hidden="true" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-accent px-1 text-[11px] font-extrabold text-primary-foreground tabular-nums"
        >
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
