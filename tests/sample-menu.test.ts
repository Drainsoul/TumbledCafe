import { describe, expect, it } from "vitest";
import { SAMPLE_MENU, sampleProductInput } from "@/lib/catalog/sample-menu";
import { productInputSchema } from "@/lib/validation/catalog";

describe("sample menu", () => {
  it("turns every sample product into valid product form input, without its recipe (linked later)", () => {
    const categoryId = crypto.randomUUID();
    for (const product of SAMPLE_MENU.flatMap((s) => s.products)) {
      const parsed = productInputSchema.safeParse(sampleProductInput(product, categoryId));
      expect(parsed.success, `${product.name}: ${parsed.error?.message}`).toBe(true);
      expect(parsed.data?.recipe ?? []).toEqual([]);
    }
  });
});
