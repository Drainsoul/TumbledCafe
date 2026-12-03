import { describe, expect, it } from "vitest";
import type { BagLineInput } from "@/lib/bag/bag";
import { MAX_TICKET_LINES, ticketReducer, ticketTotals } from "@/lib/pos/ticket";

const line = (productId: string, optionIds: string[] = [], quantity = 1): BagLineInput => ({
  productId,
  name: `Product ${productId}`,
  unitPriceCents: 1000,
  optionIds,
  optionSummary: "",
  quantity,
});

describe("ticketReducer", () => {
  it("merges the same product and options into one line", () => {
    let ticket = ticketReducer([], { type: "add", line: line("a", ["x", "y"]) });
    ticket = ticketReducer(ticket, { type: "add", line: line("a", ["y", "x"], 2) });
    expect(ticket.map((l) => l.quantity)).toEqual([3]);
  });

  it("caps a line at 20", () => {
    const ticket = ticketReducer([], { type: "add", line: line("a", [], 25) });
    expect(ticket[0].quantity).toBe(20);
  });

  it("removes and clears lines", () => {
    let ticket = ticketReducer([], { type: "add", line: line("a") });
    ticket = ticketReducer(ticket, { type: "add", line: line("b") });
    ticket = ticketReducer(ticket, { type: "remove", key: ticket[0].key });
    expect(ticket.map((l) => l.productId)).toEqual(["b"]);
    expect(ticketReducer(ticket, { type: "clear" })).toEqual([]);
  });

  it("ignores a 31st different line but still adds to an existing one", () => {
    let ticket = Array.from({ length: MAX_TICKET_LINES }, (_, i) => line(`p${i}`)).reduce((t, l) => ticketReducer(t, { type: "add", line: l }), [] as ReturnType<typeof ticketReducer>);
    ticket = ticketReducer(ticket, { type: "add", line: line("extra") });
    expect(ticket).toHaveLength(30);
    ticket = ticketReducer(ticket, { type: "add", line: line("p0") });
    expect(ticket[0].quantity).toBe(2);
  });

  it("counts items for the ticket bar", () => {
    const ticket = ticketReducer(ticketReducer([], { type: "add", line: line("a", [], 2) }), { type: "add", line: line("b") });
    expect(ticketTotals(ticket)).toEqual({ count: 3, subtotalCents: 3000 });
  });
});
