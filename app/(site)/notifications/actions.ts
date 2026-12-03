"use server";

import { z } from "zod";
import { authorizeAction } from "@/lib/auth/authorize";
import { ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { markAllNotificationsRead, markNotificationRead, unreadNotificationCount } from "@/lib/services/notifications";

export type ReadResult = { ok: true; unread: number } | { ok: false; message: string };

const idSchema = z.object({ id: z.uuid() });

export async function markNotificationReadAction(input: unknown): Promise<ReadResult> {
  const auth = await authorizeAction(ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Something went wrong. Refresh and try again." };
  const db = getDb();
  await markNotificationRead(db, auth.user.id, parsed.data.id);
  return { ok: true, unread: await unreadNotificationCount(db, auth.user.id) };
}

export async function markAllNotificationsReadAction(): Promise<ReadResult> {
  const auth = await authorizeAction(ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  await markAllNotificationsRead(getDb(), auth.user.id);
  return { ok: true, unread: 0 };
}
