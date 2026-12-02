"use client";

import PusherClient from "pusher-js";

let client: PusherClient | null | undefined;

/** The browser Pusher client, shared by every component. Null when Pusher is not configured. */
export function getPusherClient(): PusherClient | null {
  if (client !== undefined) return client;
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  client =
    key && cluster
      ? new PusherClient(key, {
          cluster,
          channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" },
        })
      : null;
  return client;
}
