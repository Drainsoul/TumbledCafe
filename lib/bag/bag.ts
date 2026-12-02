/**
 * The bag (cart) kept in the browser. Prices here are only for display; checkout re-prices
 * every line on the server from the database.
 */

export const MAX_LINE_QUANTITY = 20;

export type BagLineInput = {
  productId: string;
  name: string;
  unitPriceCents: number;
  optionIds: string[];
  optionSummary: string;
  quantity: number;
};

export type BagLine = BagLineInput & { key: string };

export type BagAction =
  | { type: "add"; line: BagLineInput }
  | { type: "setQty"; key: string; quantity: number }
  | { type: "remove"; key: string }
  | { type: "clear" };

/** Same product with the same options (in any order) is one line. */
export function lineKey(productId: string, optionIds: string[]): string {
  return `${productId}|${[...optionIds].sort().join(",")}`;
}

const clampQty = (n: number) => Math.min(MAX_LINE_QUANTITY, Math.max(0, Math.trunc(n)));

export function bagReducer(state: BagLine[], action: BagAction): BagLine[] {
  switch (action.type) {
    case "add": {
      const quantity = clampQty(action.line.quantity);
      if (quantity === 0) return state;
      const key = lineKey(action.line.productId, action.line.optionIds);
      const existing = state.find((l) => l.key === key);
      if (existing) {
        return state.map((l) => (l.key === key ? { ...l, ...action.line, key, quantity: clampQty(l.quantity + quantity) } : l));
      }
      return [...state, { ...action.line, key, quantity }];
    }
    case "setQty": {
      const quantity = clampQty(action.quantity);
      return quantity === 0 ? state.filter((l) => l.key !== action.key) : state.map((l) => (l.key === action.key ? { ...l, quantity } : l));
    }
    case "remove":
      return state.filter((l) => l.key !== action.key);
    case "clear":
      return [];
  }
}

export function bagTotals(lines: BagLine[]): { count: number; subtotalCents: number } {
  return lines.reduce(
    (totals, l) => ({ count: totals.count + l.quantity, subtotalCents: totals.subtotalCents + l.quantity * l.unitPriceCents }),
    { count: 0, subtotalCents: 0 },
  );
}

/** Reads a saved bag defensively: anything malformed is dropped. */
export function parseStoredBag(raw: string | null): BagLine[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (l): l is BagLine =>
          typeof l === "object" &&
          l !== null &&
          typeof l.productId === "string" &&
          typeof l.name === "string" &&
          Number.isSafeInteger(l.unitPriceCents) &&
          Array.isArray(l.optionIds) &&
          l.optionIds.every((id: unknown) => typeof id === "string") &&
          typeof l.optionSummary === "string" &&
          Number.isSafeInteger(l.quantity),
      )
      .reduce<BagLine[]>((bag, l) => bagReducer(bag, { type: "add", line: l }), []);
  } catch {
    return [];
  }
}

/** Read the saved bag without letting blocked storage (privacy settings, sandboxed frames) break the page. */
export function readStoredBag(read: () => string | null): BagLine[] {
  try {
    return parseStoredBag(read());
  } catch {
    return [];
  }
}
