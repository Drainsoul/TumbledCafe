import { describe, expect, it } from "vitest";
import { AMOUNT_PATTERN, formatQty, UNIT_OPTIONS, unitSuffix } from "@/lib/inventory/units";
import { isInStock, needsRestock, productStock, stockStatus } from "@/lib/inventory/stock";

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

describe("unitSuffix", () => {
  it("shows pieces as pcs and other units as they are", () => {
    expect(unitSuffix("pc")).toBe("pcs");
    expect(unitSuffix("g")).toBe("g");
    expect(unitSuffix("ml")).toBe("ml");
  });
});

describe("AMOUNT_PATTERN", () => {
  const re = new RegExp(`^(?:${AMOUNT_PATTERN})$`);
  it("accepts whole numbers with commas and rejects the rest", () => {
    expect(re.test("1,250")).toBe(true);
    expect(re.test(" 40 ")).toBe(true);
    expect(re.test("1.5")).toBe(false);
    expect(re.test("-3")).toBe(false);
    expect(re.test("abc")).toBe(false);
  });
});

describe("needsRestock", () => {
  it("is true for low and out, false for ok", () => {
    expect(needsRestock("ok")).toBe(false);
    expect(needsRestock("low")).toBe(true);
    expect(needsRestock("out")).toBe(true);
  });
});
