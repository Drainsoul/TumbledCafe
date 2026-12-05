import "server-only";
import type { OrderChange } from "@/lib/services/operations";
import { channels, events } from "./channels";
import { publish } from "./server";

/**
 * Tell every screen that cares about a committed order change. Payloads carry the order code at
 * most, never names or addresses: clients refetch what they're allowed to see.
 */
export async function publishOrderChange(change: OrderChange): Promise<void> {
  const sends = [publish(channels.kitchen, events.queueChanged, {})];
  if (change.fulfillment === "delivery") sends.push(publish(channels.riders, events.queueChanged, {}));
  if (change.customerId) {
    sends.push(publish(channels.user(change.customerId), events.orderUpdated, { code: change.code }));
    if (change.notified) sends.push(publish(channels.user(change.customerId), events.notification, {}));
  } else if (change.guestToken) {
    sends.push(publish(channels.guestOrder(change.guestToken), events.orderUpdated, { code: change.code }));
  }
  await Promise.all(sends);
}

/** A new order arrived: the kitchen board should refetch. */
export async function publishNewOrder(): Promise<void> {
  await publish(channels.kitchen, events.queueChanged, {});
}
