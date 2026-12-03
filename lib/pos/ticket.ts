import { bagReducer, bagTotals, lineKey, type BagAction, type BagLine } from "@/lib/bag/bag";
import { MAX_ORDER_LINES } from "@/lib/validation/checkout";

/** The POS ticket: the bag's line rules, in memory only (never the customer bag's storage). */
export type TicketLine = BagLine;
export const MAX_TICKET_LINES = MAX_ORDER_LINES;

export function ticketReducer(state: TicketLine[], action: BagAction): TicketLine[] {
  if (action.type === "add" && state.length >= MAX_TICKET_LINES) {
    const key = lineKey(action.line.productId, action.line.optionIds);
    if (!state.some((l) => l.key === key)) return state;
  }
  return bagReducer(state, action);
}

export const ticketTotals = bagTotals;
