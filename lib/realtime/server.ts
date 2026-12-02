import "server-only";
import Pusher from "pusher";

let pusher: Pusher | null | undefined;
let warned = false;

/** The Pusher server client, or null when Pusher keys are not configured (live updates are then skipped). */
export function getPusher(): Pusher | null {
  if (pusher !== undefined) return pusher;
  const { PUSHER_APP_ID, PUSHER_SECRET, NEXT_PUBLIC_PUSHER_KEY, NEXT_PUBLIC_PUSHER_CLUSTER } = process.env;
  pusher =
    PUSHER_APP_ID && PUSHER_SECRET && NEXT_PUBLIC_PUSHER_KEY && NEXT_PUBLIC_PUSHER_CLUSTER
      ? new Pusher({
          appId: PUSHER_APP_ID,
          key: NEXT_PUBLIC_PUSHER_KEY,
          secret: PUSHER_SECRET,
          cluster: NEXT_PUBLIC_PUSHER_CLUSTER,
          useTLS: true,
        })
      : null;
  return pusher;
}

/**
 * Tell subscribers that something changed. Call this only after the database transaction has
 * committed. A failed publish is logged, never thrown: clients refetch from the database anyway.
 */
export async function publish(channel: string, event: string, data: Record<string, unknown>): Promise<void> {
  const client = getPusher();
  if (!client) {
    if (!warned) {
      console.warn("[realtime] Pusher keys are not set; live updates are disabled.");
      warned = true;
    }
    return;
  }
  try {
    await client.trigger(channel, event, data);
  } catch (error) {
    console.error(`[realtime] publish to ${channel} failed`, error);
  }
}
