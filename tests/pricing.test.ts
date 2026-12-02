import { describe, expect, it } from "vitest";
import { defaultSelection, priceSelection, type MenuOptionGroup } from "@/lib/catalog/pricing";

const groups: MenuOptionGroup[] = [
  {
    id: "g-size",
    name: "Size",
    minSelect: 1,
    maxSelect: 1,
    options: [
      { id: "o-12", name: "12 oz", priceDeltaCents: 0, isDefault: true },
      { id: "o-16", name: "16 oz", priceDeltaCents: 2000, isDefault: false },
    ],
  },
  {
    id: "g-milk",
    name: "Milk",
    minSelect: 0,
    maxSelect: 1,
    options: [{ id: "o-oat", name: "Oat", priceDeltaCents: 3000, isDefault: false }],
  },
];

describe("priceSelection", () => {
  it("adds option prices to the base price and summarises the choice in group order", () => {
    expect(priceSelection(16000, groups, ["o-oat", "o-16"])).toEqual({
      ok: true,
      unitPriceCents: 21000,
      summary: "16 oz, Oat",
    });
  });

  it("requires a choice in a required group", () => {
    const result = priceSelection(16000, groups, []);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("Size");
  });

  it("refuses more choices than a group allows", () => {
    expect(priceSelection(16000, groups, ["o-12", "o-16"]).ok).toBe(false);
  });

  it("refuses options that don't belong to the product", () => {
    expect(priceSelection(16000, groups, ["o-12", "o-unknown"]).ok).toBe(false);
  });

  it("prices a product without options at its base price", () => {
    expect(priceSelection(9500, [], [])).toEqual({ ok: true, unitPriceCents: 9500, summary: "" });
  });
});

describe("defaultSelection", () => {
  it("picks marked defaults, and the first option of required groups without one", () => {
    expect(defaultSelection(groups)).toEqual(["o-12"]);
    const noDefault = groups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, isDefault: false })) }));
    expect(defaultSelection(noDefault)).toEqual(["o-12"]);
  });
});
