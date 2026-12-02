import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "@/lib/catalog/slug";

describe("slugify", () => {
  it("turns names into URL-safe slugs", () => {
    expect(slugify("Ham & Cheese Croissant")).toBe("ham-cheese-croissant");
    expect(slugify("  Ube Ensaymada!! ")).toBe("ube-ensaymada");
    expect(slugify("Café Latte")).toBe("cafe-latte");
  });

  it("falls back to 'item' when nothing usable is left", () => {
    expect(slugify("¡¡¡")).toBe("item");
  });

  it("caps the length at 60 characters without a trailing dash", () => {
    const slug = slugify("a".repeat(59) + " bcd");
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("uniqueSlug", () => {
  it("appends the next free number", async () => {
    const taken = ["latte", "latte-2"];
    expect(await uniqueSlug("latte", (s) => Promise.resolve(taken.includes(s)))).toBe("latte-3");
  });

  it("keeps the base when it is free", async () => {
    expect(await uniqueSlug("mocha", () => Promise.resolve(false))).toBe("mocha");
  });
});
