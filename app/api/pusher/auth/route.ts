import { getCurrentUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { guestTokenExists } from "@/lib/services/orders";
import { canSubscribe } from "@/lib/realtime/channels";
import { getPusher } from "@/lib/realtime/server";

/** Pusher private-channel authorization. Pusher's client posts socket_id and channel_name here. */
export async function POST(request: Request) {
  const pusher = getPusher();
  if (!pusher) return Response.json({ error: "Live updates are not configured." }, { status: 503 });

  const form = await request.formData();
  const socketId = form.get("socket_id");
  const channel = form.get("channel_name");
  if (typeof socketId !== "string" || typeof channel !== "string") {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  const user = await getCurrentUser();
  const viewer = user ? { id: user.id, role: user.role } : null;
  const allowed = await canSubscribe(channel, viewer, (token) => guestTokenExists(getDb(), token));
  if (!allowed) return Response.json({ error: "Forbidden." }, { status: 403 });

  return Response.json(pusher.authorizeChannel(socketId, channel));
}
