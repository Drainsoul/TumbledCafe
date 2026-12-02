import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_BYTES, imageUrl, newImageKey, validateImageUpload } from "@/lib/storage/images";
import { IMAGE_KEY_PATTERN } from "@/lib/validation/catalog";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("validateImageUpload", () => {
  it("accepts the four photo formats", () => {
    expect(validateImageUpload({ contentType: "image/png", size: 1024 * 1024 })).toEqual({ ok: true, ext: "png" });
    expect(validateImageUpload({ contentType: "image/jpeg", size: 10 })).toEqual({ ok: true, ext: "jpg" });
    expect(validateImageUpload({ contentType: "image/webp", size: 10 })).toEqual({ ok: true, ext: "webp" });
    expect(validateImageUpload({ contentType: "image/avif", size: 10 })).toEqual({ ok: true, ext: "avif" });
  });

  it("refuses other file types", () => {
    expect(validateImageUpload({ contentType: "image/gif", size: 10 })).toEqual({
      ok: false,
      error: "Use a JPG, PNG, WebP or AVIF image.",
    });
    expect(validateImageUpload({ contentType: "text/html", size: 10 }).ok).toBe(false);
  });

  it("refuses files over 5 MB and empty files", () => {
    expect(MAX_IMAGE_BYTES).toBe(5 * 1024 * 1024);
    expect(validateImageUpload({ contentType: "image/png", size: MAX_IMAGE_BYTES + 1 })).toEqual({
      ok: false,
      error: "Images must be 5 MB or smaller.",
    });
    expect(validateImageUpload({ contentType: "image/png", size: 0 }).ok).toBe(false);
  });
});

describe("newImageKey", () => {
  it("makes keys the product form accepts", () => {
    expect(newImageKey("webp")).toMatch(IMAGE_KEY_PATTERN);
    expect(newImageKey("png")).not.toBe(newImageKey("png"));
  });
});

describe("imageUrl", () => {
  it("returns null without a key", () => {
    expect(imageUrl(null)).toBeNull();
  });

  it("serves from the R2 public URL when it is set", () => {
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "https://images.example.com/");
    expect(imageUrl("products/a.png")).toBe("https://images.example.com/products/a.png");
  });

  it("falls back to the local dev upload route", () => {
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "");
    expect(imageUrl("products/a.png")).toBe("/api/dev-uploads/products/a.png");
  });
});
