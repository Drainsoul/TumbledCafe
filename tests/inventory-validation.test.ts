import { describe, expect, it } from "vitest";
import { itemInputSchema, itemUpdateSchema, movementInputSchema, recipeSchema } from "@/lib/validation/inventory";

const WHOLE = "Use a whole number, like 500.";
const messages = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues.map((i) => i.message) ?? [];

describe("movementInputSchema", () => {
  for (const bad of ["1.5", "-3", "abc", ""]) {
    it(`rejects ${JSON.stringify(bad)}`, () => {
      const r = movementInputSchema.safeParse({ kind: "restock", amount: bad, note: "" });
      expect(r.success).toBe(false);
      expect(messages(r)).toContain(WHOLE);
    });
  }
  it("rejects amounts over the maximum", () => {
    expect(movementInputSchema.safeParse({ kind: "waste", amount: "99999999", note: "" }).success).toBe(false);
  });
  it("parses commas", () => {
    const r = movementInputSchema.parse({ kind: "restock", amount: "1,000", note: "" });
    expect(r.amount).toBe(1000);
  });
  it("requires restock and waste above 0 but lets adjust be 0", () => {
    expect(movementInputSchema.safeParse({ kind: "restock", amount: "0", note: "" }).success).toBe(false);
    expect(movementInputSchema.safeParse({ kind: "waste", amount: "0", note: "" }).success).toBe(false);
    expect(movementInputSchema.safeParse({ kind: "adjust", amount: "0", note: "" }).success).toBe(true);
  });
  it("turns an empty note into null and limits length", () => {
    expect(movementInputSchema.parse({ kind: "adjust", amount: "5", note: "  " }).note).toBeNull();
    expect(movementInputSchema.parse({ kind: "adjust", amount: "5", note: " spilled " }).note).toBe("spilled");
    expect(movementInputSchema.safeParse({ kind: "adjust", amount: "5", note: "x".repeat(201) }).success).toBe(false);
  });
});

describe("itemInputSchema", () => {
  it("parses a valid item and defaults the opening quantity", () => {
    const r = itemInputSchema.parse({ name: " Milk ", unit: "ml", lowStockThreshold: "1,000" });
    expect(r).toEqual({ name: "Milk", unit: "ml", lowStockThreshold: 1000, openingQty: 0 });
  });
  it.each(["", "  "])("treats a blank opening amount (%j) as 0", (openingQty) => {
    expect(itemInputSchema.parse({ name: "Milk", unit: "ml", lowStockThreshold: "10", openingQty }).openingQty).toBe(0);
  });
  it("reports field errors", () => {
    const r = itemInputSchema.safeParse({ name: " ", unit: "kg", lowStockThreshold: "1.5", openingQty: "x" });
    expect(messages(r)).toEqual(expect.arrayContaining(["Enter an item name.", "Choose a unit.", WHOLE]));
  });
  it("update takes only name and threshold", () => {
    expect(itemUpdateSchema.parse({ name: "Oat", lowStockThreshold: "0", unit: "g" })).toEqual({ name: "Oat", lowStockThreshold: 0 });
  });
});

describe("recipeSchema", () => {
  const a = "6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11";
  const b = "7f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a12";
  it("outputs numbers", () => {
    expect(recipeSchema.parse([{ itemId: a, qtyPerUnit: "18" }, { itemId: b, qtyPerUnit: "200" }])).toEqual([
      { itemId: a, qtyPerUnit: 18 },
      { itemId: b, qtyPerUnit: 200 },
    ]);
  });
  it("rejects duplicate items", () => {
    const r = recipeSchema.safeParse([{ itemId: a, qtyPerUnit: "1" }, { itemId: a, qtyPerUnit: "2" }]);
    expect(messages(r)).toContain("Each item can appear only once in a recipe.");
  });
  it("rejects zero, over-max and bad ids", () => {
    expect(recipeSchema.safeParse([{ itemId: a, qtyPerUnit: "0" }]).success).toBe(false);
    expect(recipeSchema.safeParse([{ itemId: a, qtyPerUnit: "100001" }]).success).toBe(false);
    expect(messages(recipeSchema.safeParse([{ itemId: "x", qtyPerUnit: "1" }]))).toContain("Choose an item.");
  });
  it("allows at most 20 lines", () => {
    const lines = Array.from({ length: 21 }, (_, i) => ({ itemId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, qtyPerUnit: "1" }));
    expect(recipeSchema.safeParse(lines).success).toBe(false);
  });
});
