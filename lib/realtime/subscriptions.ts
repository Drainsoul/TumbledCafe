/**
 * Shared Pusher channel subscriptions. Several components can listen on one channel (the bell,
 * the toaster and an order page all use the user's channel), so each takes a reference and the
 * channel is only unsubscribed when the last one lets go.
 */
export function createChannelRegistry(subscribe: (channel: string) => void, unsubscribe: (channel: string) => void) {
  const counts = new Map<string, number>();
  return {
    acquire(channel: string) {
      const n = counts.get(channel) ?? 0;
      counts.set(channel, n + 1);
      if (n === 0) subscribe(channel);
    },
    release(channel: string) {
      const n = counts.get(channel) ?? 0;
      if (n <= 0) return;
      if (n === 1) {
        counts.delete(channel);
        unsubscribe(channel);
      } else {
        counts.set(channel, n - 1);
      }
    },
    count: (channel: string) => counts.get(channel) ?? 0,
  };
}
