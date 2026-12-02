import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDevLocalStorage, verifyDevUploadToken } from "@/lib/storage/dev-local";

const key = "products/6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11.png";

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function ticket(size = 2048) {
  const { url } = await createDevLocalStorage().createUpload(key, "image/png", size);
  const params = new URL(url, "http://localhost").searchParams;
  return { size: Number(params.get("size")), expires: Number(params.get("expires")), token: params.get("token")! };
}

describe("dev upload tokens", () => {
  it("accepts the URL it issued", async () => {
    const t = await ticket();
    expect(verifyDevUploadToken({ key, contentType: "image/png", ...t })).toBe(true);
  });

  it("rejects a different size, type or key", async () => {
    const t = await ticket();
    expect(verifyDevUploadToken({ key, contentType: "image/png", ...t, size: t.size + 1 })).toBe(false);
    expect(verifyDevUploadToken({ key, contentType: "image/webp", ...t })).toBe(false);
    expect(verifyDevUploadToken({ key: key.replace(".png", ".jpg"), contentType: "image/png", ...t })).toBe(false);
  });

  it("rejects an expired URL", async () => {
    const t = await ticket();
    vi.useFakeTimers();
    vi.setSystemTime(t.expires + 1);
    expect(verifyDevUploadToken({ key, contentType: "image/png", ...t })).toBe(false);
  });
});
