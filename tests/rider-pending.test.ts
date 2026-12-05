import { describe, expect, it } from "vitest";
import type { RiderBoard, RiderCard } from "@/lib/services/riders";
import { applyRiderPending, type RiderMove } from "@/lib/staff/rider-pending";

const ME = "11111111-1111-4111-8111-111111111111";

const card = (code: string, over: Partial<RiderCard> = {}): RiderCard => ({
  id: `id-${code}`,
  code,
  status: "ready",
  displayName: "Cara",
  addressLine: "12 Mabini St",
  items: [],
  readyAt: "2026-12-03T01:00:00.000Z",
  leftAt: null,
  riderId: null,
  riderName: null,
  paymentMethod: "wallet",
  paymentStatus: "paid",
  totalCents: 14400,
  detail: null,
  ...over,
});

const board = (over: Partial<RiderBoard> = {}): RiderBoard => ({
  now: "2026-12-03T01:05:00.000Z",
  claimable: [],
  mine: [],
  others: [],
  viewer: { id: ME, canManage: false },
  ...over,
});

const apply = (b: RiderBoard, moves: [string, RiderMove][]) => applyRiderPending(b, new Map(moves), ME);
const codes = (b: RiderBoard) => ({ claimable: b.claimable.map((c) => c.code), mine: b.mine.map((c) => c.code), others: b.others.map((c) => c.code) });

describe("applyRiderPending", () => {
  it("leaves the board alone with nothing pending", () => {
    const b = board({ claimable: [card("TC-AAAA")] });
    expect(applyRiderPending(b, new Map(), ME)).toBe(b);
  });

  it("moves a claimed card into mine, held by the viewer", () => {
    const out = apply(board({ claimable: [card("TC-AAAA"), card("TC-BBBB")] }), [["id-TC-AAAA", "claim"]]);
    expect(codes(out)).toEqual({ claimable: ["TC-BBBB"], mine: ["TC-AAAA"], others: [] });
    expect(out.mine[0].riderId).toBe(ME);
  });

  it("moves a released card back to claimable", () => {
    const out = apply(board({ mine: [card("TC-AAAA", { riderId: ME })] }), [["id-TC-AAAA", "release"]]);
    expect(codes(out)).toEqual({ claimable: ["TC-AAAA"], mine: [], others: [] });
    expect(out.claimable[0].riderId).toBeNull();
  });

  it("marks a picked-up card on the way and puts it first", () => {
    const out = apply(board({ mine: [card("TC-AAAA", { riderId: ME }), card("TC-BBBB", { riderId: ME })] }), [["id-TC-BBBB", "pickUp"]]);
    expect(out.mine.map((c) => [c.code, c.status])).toEqual([
      ["TC-BBBB", "out_for_delivery"],
      ["TC-AAAA", "ready"],
    ]);
  });

  it("removes delivered and cancelled cards from any list", () => {
    const out = apply(board({ mine: [card("TC-AAAA", { riderId: ME, status: "out_for_delivery" })], others: [card("TC-BBBB", { riderId: "x" })] }), [
      ["id-TC-AAAA", "deliver"],
      ["id-TC-BBBB", "cancel"],
    ]);
    expect(codes(out)).toEqual({ claimable: [], mine: [], others: [] });
  });

  it("releases another rider's card back to claimable for a manager", () => {
    const out = apply(board({ others: [card("TC-BBBB", { riderId: "x", riderName: "Rex" })] }), [["id-TC-BBBB", "release"]]);
    expect(codes(out)).toEqual({ claimable: ["TC-BBBB"], mine: [], others: [] });
  });

  it("ignores moves for cards it doesn't have", () => {
    const b = board({ claimable: [card("TC-AAAA")] });
    expect(codes(apply(b, [["id-TC-ZZZZ", "claim"]]))).toEqual(codes(b));
  });
});
