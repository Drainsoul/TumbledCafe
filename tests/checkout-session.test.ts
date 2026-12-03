import { describe, expect, it } from "vitest";
import { TABLE_SESSION_MS, parseOrderMode, parseTableSession } from "@/lib/checkout/session";

const now = Date.UTC(2026, 11, 3, 2, 0);
const session = { token: "F9EO4d4ltVxM1GC5c6qC3E4YO1usn7U9", tableNumber: 5, startedAt: now - 60_000 };

describe("parseTableSession", () => {
  it("reads a fresh session", () => {
    expect(parseTableSession(JSON.stringify(session), now)).toEqual(session);
  });

  it("drops a session older than three hours", () => {
    const old = { ...session, startedAt: now - TABLE_SESSION_MS - 1 };
    expect(TABLE_SESSION_MS).toBe(3 * 60 * 60 * 1000);
    expect(parseTableSession(JSON.stringify(old), now)).toBeNull();
  });

  it("drops malformed or mistyped data", () => {
    expect(parseTableSession(null, now)).toBeNull();
    expect(parseTableSession("{not json", now)).toBeNull();
    expect(parseTableSession(JSON.stringify({ ...session, tableNumber: "5" }), now)).toBeNull();
    expect(parseTableSession(JSON.stringify({ ...session, token: "short" }), now)).toBeNull();
    expect(parseTableSession(JSON.stringify({ ...session, startedAt: now + 60_000 }), now)).toBeNull();
  });
});

describe("parseOrderMode", () => {
  it("accepts the three modes and defaults to pickup", () => {
    expect(parseOrderMode("delivery")).toBe("delivery");
    expect(parseOrderMode("in-store")).toBe("in-store");
    expect(parseOrderMode("boat")).toBe("pickup");
    expect(parseOrderMode(null)).toBe("pickup");
  });
});
