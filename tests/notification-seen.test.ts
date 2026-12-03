import { describe, expect, it } from "vitest";
import { EMPTY_MARK, newSince } from "@/lib/notifications/seen";

const n = (id: string, createdAt: string) => ({ id, createdAt });
const A = n("a", "2026-12-03T01:00:00.000Z");
const B = n("b", "2026-12-03T01:01:00.000Z");
const C = n("c", "2026-12-03T01:02:00.000Z");

describe("newSince", () => {
  it("toasts nothing on a first look, and remembers the newest", () => {
    expect(newSince([C, B, A], null)).toEqual({ fresh: [], seen: { id: "c", createdAt: C.createdAt } });
  });

  it("toasts a brand-new account's first notification: an empty first look still leaves a mark", () => {
    const first = newSince([], null);
    expect(first).toEqual({ fresh: [], seen: EMPTY_MARK });
    expect(newSince([A], first.seen)).toEqual({ fresh: [A], seen: { id: "a", createdAt: A.createdAt } });
  });

  it("returns what arrived since, oldest first", () => {
    expect(newSince([C, B, A], { id: "a", createdAt: A.createdAt })).toEqual({ fresh: [B, C], seen: { id: "c", createdAt: C.createdAt } });
  });

  it("breaks a tie on time by id", () => {
    const B2 = n("b2", B.createdAt);
    expect(newSince([B2, B, A], { id: "b", createdAt: B.createdAt }).fresh).toEqual([B2]);
  });

  it("keeps what it had when nothing is new", () => {
    const seen = { id: "c", createdAt: C.createdAt };
    expect(newSince([C, B], seen)).toEqual({ fresh: [], seen });
  });
});
