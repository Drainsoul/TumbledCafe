import { hasRole, type Role } from "@/lib/auth/roles";

/** Every Pusher channel the app uses. All are private: the server must authorize each subscription. */
export const channels = {
  /** A signed-in customer's own notifications and order updates. */
  user: (userId: string) => `private-user-${userId}`,
  /** One order, for guests who track it through their private link. */
  guestOrder: (guestToken: string) => `private-order-${guestToken}`,
  kitchen: "private-staff-kitchen",
  pos: "private-staff-pos",
  riders: "private-staff-riders",
} as const;

export const events = {
  orderUpdated: "order.updated",
  notification: "notification.created",
  queueChanged: "queue.changed",
} as const;

const STAFF_CHANNEL_ROLES: Record<string, readonly Role[]> = {
  [channels.kitchen]: ["barista", "cashier", "manager", "owner"],
  [channels.pos]: ["cashier", "manager", "owner"],
  [channels.riders]: ["rider", "manager", "owner"],
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GUEST_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

export type ChannelViewer = { id: string; role: Role } | null;

/**
 * Decide whether `viewer` may subscribe to `channel`.
 * `isValidGuestToken` checks that a guest order with that private token exists.
 */
export async function canSubscribe(
  channel: string,
  viewer: ChannelViewer,
  isValidGuestToken: (token: string) => Promise<boolean>,
): Promise<boolean> {
  if (channel.startsWith("private-user-")) {
    const id = channel.slice("private-user-".length);
    return viewer != null && UUID.test(id) && viewer.id.toLowerCase() === id.toLowerCase();
  }
  if (channel.startsWith("private-order-")) {
    const token = channel.slice("private-order-".length);
    return GUEST_TOKEN.test(token) && (await isValidGuestToken(token));
  }
  const allowed = STAFF_CHANNEL_ROLES[channel];
  return allowed != null && viewer != null && hasRole(viewer.role, allowed);
}
