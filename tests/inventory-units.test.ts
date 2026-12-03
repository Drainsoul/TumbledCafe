import { describe, expect, it } from "vitest";
import { formatQty, UNIT_OPTIONS } from "@/lib/inventory/units";
import { isInStock, productStock, stockStatus } from "@/lib/inventory/stock";

describe("formatQty", () => {
  it("groups thousands and pluralises pieces", () => {
    expect(formatQty(1250, "g")).toBe("1,250 g");
    expect(formatQty(500, "ml")).toBe("500 ml");
    expect(formatQty(1, "pc")).toBe("1 pc");
    expect(formatQty(3, "pc")).toBe("3 pcs");
  });
  it("offers the three units", () => {
    expect(UNIT_OPTIONS.map((u) => u.value)).toEqual(["g", "ml", "pc"]);
  });
});

describe("stockStatus", () => {
  it("is out at 0, low at or below the threshold, else ok", () => {
    expect(stockStatus(0, 5)).toBe("out");
    expect(stockStatus(5, 5)).toBe("low");
    expect(stockStatus(6, 5)).toBe("ok");
    expect(stockStatus(0, 0)).toBe("out");
  });
});

describe("productStock", () => {
  it("is untracked with no lines", () => {
    expect(productStock([])).toEqual({ makeable: null, shortItems: [] });
    expect(isInStock(productStock([]))).toBe(true);
  });
  it("uses the scarcest ingredient", () => {
    const beans = { name: "Beans", qtyPerUnit: 18, qtyOnHand: 1000 };
    const short = productStock([beans, { name: "Milk", qtyPerUnit: 200, qtyOnHand: 150 }]);
    expect(short).toEqual({ makeable: 0, shortItems: ["Milk"] });
    expect(isInStock(short)).toBe(false);
    const ok = productStock([beans, { name: "Milk", qtyPerUnit: 200, qtyOnHand: 1000 }]);
    expect(ok).toEqual({ makeable: 5, shortItems: [] });
    expect(isInStock(ok)).toBe(true);
  });
});
