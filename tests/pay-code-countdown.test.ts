import { describe, expect, it } from "vitest";
import { formatCountdown } from "@/lib/wallet/countdown";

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
