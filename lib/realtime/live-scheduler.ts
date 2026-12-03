/**
 * When to refetch a live screen: on demand (a Pusher event, focus, reconnect) and, without Pusher,
 * on a timer while the tab is visible. Overlapping requests are coalesced: one refetch in flight,
 * at most one more queued behind it. Pure and timer-injected so it can be tested without a browser.
 */
export type LiveScheduler = {
  trigger(): void;
  start(): void;
  stop(): void;
  onVisibilityChange(): void;
  state(): "idle" | "running";
};

type IntervalId = number | ReturnType<typeof setInterval>;

export function createLiveScheduler(opts: {
  refetch: () => Promise<void>;
  /** Poll interval in ms, or null when live events drive refetches. */
  pollMs: number | null;
  setInterval: (fn: () => void, ms: number) => IntervalId;
  clearInterval: (id: IntervalId) => void;
  isVisible: () => boolean;
}): LiveScheduler {
  let running = false;
  let inFlight = false;
  let queued = false;
  let timer: IntervalId | null = null;

  const run = () => {
    inFlight = true;
    opts
      .refetch()
      .catch(() => {
        // The next trigger or poll tries again; screens keep showing what they had.
      })
      .finally(() => {
        inFlight = false;
        if (queued) {
          queued = false;
          run();
        }
      });
  };

  const trigger = () => {
    if (inFlight) queued = true;
    else run();
  };

  const startTimer = () => {
    if (timer === null && opts.pollMs !== null && opts.isVisible()) timer = opts.setInterval(trigger, opts.pollMs);
  };
  const stopTimer = () => {
    if (timer !== null) opts.clearInterval(timer);
    timer = null;
  };

  return {
    trigger,
    start() {
      running = true;
      startTimer();
    },
    stop() {
      running = false;
      stopTimer();
    },
    onVisibilityChange() {
      if (!running) return;
      if (opts.isVisible()) {
        trigger();
        startTimer();
      } else {
        stopTimer();
      }
    },
    state: () => (running ? "running" : "idle"),
  };
}
