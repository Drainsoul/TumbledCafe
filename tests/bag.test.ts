import { describe, expect, it } from "vitest";
import { MAX_LINE_QUANTITY, bagReducer, bagTotals, lineKey, type BagLineInput } from "@/lib/bag/bag";

const latte: BagLineInput = {
  productId: "p-latte",
  name: "Spanish Latte",
  unitPriceCents: 21000,
  optionIds: ["o-oat", "o-16"],
  optionSummary: "16 oz, Oat",
  quantity: 1,
};
const ensaymada: BagLineInput = {
  productId: "p-ens",
  name: "Ube Ensaymada",
  unitPriceCents: 9500,
  optionIds: [],
  optionSummary: "",
  quantity: 1,
};

describe("bagReducer", () => {
  it("merges the same product with the same options, whatever order the options came in", () => {
    let bag = bagReducer([], { type: "add", line: latte });
    bag = bagReducer(bag, { type: "add", line: { ...latte, optionIds: ["o-16", "o-oat"] } });
    expect(bag).toHaveLength(1);
    expect(bag[0].quantity).toBe(2);
    expect(bag[0].key).toBe(lineKey(latte.productId, latte.optionIds));
  });

  it("keeps different options on separate lines", () => {
    let bag = bagReducer([], { type: "add", line: latte });
    bag = bagReducer(bag, { type: "add", line: { ...latte, optionIds: ["o-12"], optionSummary: "12 oz" } });
    expect(bag).toHaveLength(2);
  });

  it("removes a line when its quantity is set to 0", () => {
    const bag = bagReducer([], { type: "add", line: latte });
    expect(bagReducer(bag, { type: "setQty", key: bag[0].key, quantity: 0 })).toEqual([]);
  });

  it("caps a line at the maximum quantity", () => {
    expect(MAX_LINE_QUANTITY).toBe(20);
    let bag = bagReducer([], { type: "add", line: { ...latte, quantity: 15 } });
    bag = bagReducer(bag, { type: "add", line: { ...latte, quantity: 10 } });
    expect(bag[0].quantity).toBe(20);
    expect(bagReducer(bag, { type: "setQty", key: bag[0].key, quantity: 99 })[0].quantity).toBe(20);
  });

  it("removes and clears lines", () => {
    let bag = bagReducer([], { type: "add", line: latte });
    bag = bagReducer(bag, { type: "add", line: ensaymada });
    expect(bagReducer(bag, { type: "remove", key: bag[0].key }).map((l) => l.name)).toEqual(["Ube Ensaymada"]);
    expect(bagReducer(bag, { type: "clear" })).toEqual([]);
  });

  it("ignores lines with an invalid quantity", () => {
    expect(bagReducer([], { type: "add", line: { ...latte, quantity: 0 } })).toEqual([]);
  });
});

describe("bagTotals", () => {
  it("counts items and adds up the subtotal", () => {
    let bag = bagReducer([], { type: "add", line: { ...latte, quantity: 2 } });
    bag = bagReducer(bag, { type: "add", line: ensaymada });
    expect(bagTotals(bag)).toEqual({ count: 3, subtotalCents: 51500 });
  });
});

describe("parseStoredBag", () => {
  it("restores a saved bag and drops malformed lines", async () => {
    const { parseStoredBag } = await import("@/lib/bag/bag");
    const saved = JSON.stringify([{ ...latte, key: "x" }, { name: "broken" }, { ...ensaymada, quantity: 2.5 }]);
    const bag = parseStoredBag(saved);
    expect(bag.map((l) => l.name)).toEqual(["Spanish Latte"]);
    expect(bag[0].key).toBe(lineKey(latte.productId, latte.optionIds));
    expect(parseStoredBag("not json")).toEqual([]);
    expect(parseStoredBag(null)).toEqual([]);
  });
});

describe("readStoredBag", () => {
  it("falls back to an empty bag when storage is blocked", async () => {
    const { readStoredBag } = await import("@/lib/bag/bag");
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    expect(readStoredBag(blocked)).toEqual([]);
    expect(readStoredBag(() => JSON.stringify([latte])).map((l) => l.name)).toEqual(["Spanish Latte"]);
  });
});
