import { describe, expect, it } from "vitest";
import { categoryInputSchema, productInputSchema, type ProductFormValues } from "@/lib/validation/catalog";

const base: ProductFormValues = {
  categoryId: "6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11",
  name: "Spanish Latte",
  description: "Espresso, fresh milk, condensed milk",
  price: "160",
  isAvailable: true,
  imageKey: null,
  optionGroups: [
    {
      name: "Size",
      minSelect: 1,
      maxSelect: 1,
      options: [
        { name: "12 oz", priceDelta: "0", isDefault: true },
        { name: "16 oz", priceDelta: "20", isDefault: false },
      ],
    },
  ],
};

const messages = (values: ProductFormValues) => {
  const result = productInputSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("productInputSchema", () => {
  it("converts typed prices to centavos", () => {
    const parsed = productInputSchema.parse({ ...base, price: "₱1,250.50" });
    expect(parsed.priceCents).toBe(125050);
    expect(parsed.optionGroups[0].options[1].priceDeltaCents).toBe(2000);
  });

  it("rejects a price with more than two decimals", () => {
    expect(messages({ ...base, price: "1.234" })).toContain("Enter a price like 160 or 160.50");
  });

  it("rejects negative and empty prices", () => {
    expect(messages({ ...base, price: "-5" })).toContain("Enter a price like 160 or 160.50");
    expect(messages({ ...base, price: "" })).toContain("Enter a price like 160 or 160.50");
  });

  it("rejects prices too large to store instead of crashing on save", () => {
    expect(messages({ ...base, price: "99999999" })).toContain("Prices must be ₱100,000 or less.");
    const g = { ...base.optionGroups[0], options: [{ name: "Gold leaf", priceDelta: "1600000000", isDefault: false }] };
    expect(messages({ ...base, optionGroups: [g] })).toContain("Prices must be ₱100,000 or less.");
    expect(productInputSchema.parse({ ...base, price: "100000" }).priceCents).toBe(10_000_000);
  });

  it("rejects a required group with no options", () => {
    const g = { ...base.optionGroups[0], options: [] };
    expect(messages({ ...base, optionGroups: [g] })).toContain("Add at least one option to each group.");
  });

  it("rejects a group whose minimum is above its maximum", () => {
    const g = { ...base.optionGroups[0], minSelect: 2, maxSelect: 1 };
    expect(messages({ ...base, optionGroups: [g] }).length).toBeGreaterThan(0);
  });

  it("rejects a maximum larger than the number of options", () => {
    const g = { ...base.optionGroups[0], minSelect: 0, maxSelect: 3 };
    expect(messages({ ...base, optionGroups: [g] }).join(" ")).toContain("Size");
  });

  it("rejects duplicate option names in a group", () => {
    const g = {
      ...base.optionGroups[0],
      options: [
        { name: "Oat", priceDelta: "30", isDefault: false },
        { name: "oat", priceDelta: "30", isDefault: false },
      ],
    };
    expect(messages({ ...base, optionGroups: [g] }).length).toBeGreaterThan(0);
  });

  it("rejects two defaults in a pick-one group", () => {
    const g = {
      ...base.optionGroups[0],
      options: base.optionGroups[0].options.map((o) => ({ ...o, isDefault: true })),
    };
    expect(messages({ ...base, optionGroups: [g] }).length).toBeGreaterThan(0);
  });

  it("only accepts image keys in the products/ folder", () => {
    const key = "products/6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11.webp";
    expect(productInputSchema.safeParse({ ...base, imageKey: key }).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, imageKey: "../secrets.txt" }).success).toBe(false);
  });
});

describe("categoryInputSchema", () => {
  it("requires a name and accepts a sort order", () => {
    expect(categoryInputSchema.parse({ name: " Coffee ", sortOrder: 2 })).toEqual({ name: "Coffee", sortOrder: 2 });
    expect(categoryInputSchema.safeParse({ name: "", sortOrder: 0 }).success).toBe(false);
  });
});
