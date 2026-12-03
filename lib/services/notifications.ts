import { and, count, desc, eq, isNull } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import { notifications, orders, type NotificationKind } from "@/lib/db/schema";

export type NotificationRow = {
  id: string;
  orderCode: string | null;
  kind: NotificationKind;
  title: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
};

/** Write a notification. Call it inside the transaction that made the change it describes. */
export async function addNotification(
  tx: Db | DbTx,
  input: { userId: string; orderId: string | null; kind: NotificationKind; title: string; body: string },
): Promise<void> {
  await tx.insert(notifications).values(input);
}

export function listNotifications(db: Db, userId: string, limit = 50): Promise<NotificationRow[]> {
  return db
    .select({
      id: notifications.id,
      orderCode: orders.code,
      kind: notifications.kind,
      title: notifications.title,
      body: notifications.body,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .leftJoin(orders, eq(orders.id, notifications.orderId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit);
}

export async function unreadNotificationCount(db: Db, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row?.n ?? 0;
}

/** The bell's count and the latest few, for toasts. */
export async function notificationSummary(db: Db, userId: string): Promise<{ unread: number; latest: NotificationRow[] }> {
  const [unread, latest] = await Promise.all([unreadNotificationCount(db, userId), listNotifications(db, userId, 10)]);
  return { unread, latest };
}

/** Mark one of the person's own notifications read. Someone else's id changes nothing. */
export async function markNotificationRead(db: Db, userId: string, id: string): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId), isNull(notifications.readAt)));
}

export async function markAllNotificationsRead(db: Db, userId: string): Promise<number> {
  const rows = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return rows.length;
}
