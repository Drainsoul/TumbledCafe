import { describe, expect, it } from "vitest";
import { formatCountdown, reconcilePayCode } from "@/lib/wallet/countdown";

describe("formatCountdown", () => {
  it("shows minutes and seconds, rounding up so 0:00 means expired", () => {
    expect(formatCountdown(252_000)).toBe("4:12");
    expect(formatCountdown(300_000)).toBe("5:00");
    expect(formatCountdown(1)).toBe("0:01");
    expect(formatCountdown(59_001)).toBe("1:00");
  });

  it("never goes negative", () => {
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(-5)).toBe("0:00");
  });
});

describe("reconcilePayCode", () => {
  const a = { code: "111111", expiresAt: "2026-12-03T01:05:00.000Z" };
  const b = { code: "222222", expiresAt: "2026-12-03T01:06:00.000Z" };

  it("takes the server's view after a refresh: a used or expired code disappears", () => {
    expect(reconcilePayCode(a, null)).toBeNull();
    expect(reconcilePayCode(null, a)).toEqual(a);
    expect(reconcilePayCode(a, a)).toEqual(a);
  });

  it("ignores a refresh that predates a newer code made on this page", () => {
    expect(reconcilePayCode(b, a)).toEqual(b);
  });
});
