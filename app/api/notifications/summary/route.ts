import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { notificationSummary } from "@/lib/services/notifications";

const NO_STORE = { "Cache-Control": "no-store" };

/** The bell's unread count and the latest notifications, for the signed-in account only. */
export async function GET() {
  await connection();
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in first." }, { status: 401, headers: NO_STORE });
  return Response.json(await notificationSummary(getDb(), user.id), { headers: NO_STORE });
}
