import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationList } from "@/components/notifications/notification-list";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireUserPage } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { listNotifications } from "@/lib/services/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <PageShell title="Notifications" description="Updates about your orders and wallet.">
      <Suspense fallback={<CardSkeleton height={320} />}>
        <Notifications />
      </Suspense>
    </PageShell>
  );
}

async function Notifications() {
  const user = await requireUserPage("/notifications");
  const rows = await listNotifications(getDb(), user.id);
  return (
    <NotificationList
      initial={rows.map((n) => ({ ...n, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }))}
    />
  );
}
