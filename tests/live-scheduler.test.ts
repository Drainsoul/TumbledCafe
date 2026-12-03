import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveScheduler } from "@/lib/realtime/live-scheduler";
import { createChannelRegistry } from "@/lib/realtime/subscriptions";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(pollMs: number | null) {
  let visible = true;
  const resolvers: (() => void)[] = [];
  const refetch = vi.fn(() => new Promise<void>((resolve) => resolvers.push(resolve)));
  const scheduler = createLiveScheduler({
    refetch,
    pollMs,
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (id) => clearInterval(id),
    isVisible: () => visible,
  });
  const settle = async () => {
    while (resolvers.length) resolvers.shift()!();
    await Promise.resolve();
    await Promise.resolve();
  };
  return { scheduler, refetch, settle, setVisible: (v: boolean) => (visible = v) };
}

describe("createLiveScheduler", () => {
  it("polls at the interval while the tab is visible", async () => {
    const { scheduler, refetch, settle } = setup(5000);
    scheduler.start();
    expect(scheduler.state()).toBe("running");
    vi.advanceTimersByTime(5000);
    await settle();
    vi.advanceTimersByTime(5000);
    await settle();
    expect(refetch).toHaveBeenCalledTimes(2);
    scheduler.stop();
    vi.advanceTimersByTime(20_000);
    expect(refetch).toHaveBeenCalledTimes(2);
    expect(scheduler.state()).toBe("idle");
  });

  it("pauses while hidden and refetches at once when the tab comes back", async () => {
    const { scheduler, refetch, settle, setVisible } = setup(5000);
    scheduler.start();
    setVisible(false);
    scheduler.onVisibilityChange();
    vi.advanceTimersByTime(30_000);
    expect(refetch).not.toHaveBeenCalled();
    setVisible(true);
    scheduler.onVisibilityChange();
    expect(refetch).toHaveBeenCalledTimes(1);
    await settle();
    vi.advanceTimersByTime(5000);
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("coalesces triggers that arrive while a refetch is in flight", async () => {
    const { scheduler, refetch, settle } = setup(null);
    scheduler.trigger();
    scheduler.trigger();
    scheduler.trigger();
    expect(refetch).toHaveBeenCalledTimes(1);
    await settle();
    expect(refetch).toHaveBeenCalledTimes(2);
    await settle();
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("never polls without an interval (live mode)", () => {
    const { scheduler, refetch } = setup(null);
    scheduler.start();
    vi.advanceTimersByTime(60_000);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("keeps going after a failed refetch", async () => {
    let calls = 0;
    const refetch = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
    });
    const scheduler = createLiveScheduler({ refetch, pollMs: null, setInterval, clearInterval, isVisible: () => true });
    scheduler.trigger();
    scheduler.trigger();
    await vi.runAllTimersAsync();
    expect(refetch).toHaveBeenCalledTimes(2);
  });
});

describe("createChannelRegistry", () => {
  it("subscribes once and unsubscribes only when the last listener leaves", () => {
    const subscribe = vi.fn();
    const unsubscribe = vi.fn();
    const registry = createChannelRegistry(subscribe, unsubscribe);
    registry.acquire("private-user-1");
    registry.acquire("private-user-1");
    expect(subscribe).toHaveBeenCalledTimes(1);
    registry.release("private-user-1");
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(registry.count("private-user-1")).toBe(1);
    registry.release("private-user-1");
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    registry.release("private-user-1");
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(registry.count("private-user-1")).toBe(0);
  });
});

describe("publish without Pusher keys (regression pin)", () => {
  it("resolves without throwing", async () => {
    vi.stubEnv("PUSHER_APP_ID", "");
    const { publish } = await import("@/lib/realtime/server");
    await expect(publish("private-staff-kitchen", "queue.changed", {})).resolves.toBeUndefined();
    vi.unstubAllEnvs();
  });
});
