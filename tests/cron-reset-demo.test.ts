import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { resetMock, revalidateTagMock } = vi.hoisted(() => ({
  resetMock: vi.fn(),
  revalidateTagMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/services/demo-reset", () => ({ resetDemoStore: resetMock }));
vi.mock("next/cache", () => ({ revalidateTag: revalidateTagMock }));

import { GET } from "@/app/api/cron/reset-demo/route";

describe("GET /api/cron/reset-demo", () => {
  const prevCron = process.env.CRON_SECRET;
  const prevDemo = process.env.SEED_DEMO_PASSWORD;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "super-secret-cron-token";
    process.env.SEED_DEMO_PASSWORD = "demo-password-123";
  });

  afterEach(() => {
    if (prevCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevCron;
    if (prevDemo === undefined) delete process.env.SEED_DEMO_PASSWORD;
    else process.env.SEED_DEMO_PASSWORD = prevDemo;
  });

  it("returns 503 when CRON_SECRET is missing", async () => {
    delete process.env.CRON_SECRET;
    const req = new NextRequest("http://localhost:3000/api/cron/reset-demo", {
      headers: { authorization: "Bearer anything" },
    });
    const res = await GET(req);
    expect(res.status).toBe(503);
    expect(resetMock).not.toHaveBeenCalled();
  });

  it("returns 401 when the Authorization header is missing or wrong", async () => {
    const missing = await GET(new NextRequest("http://localhost:3000/api/cron/reset-demo"));
    expect(missing.status).toBe(401);

    const wrong = await GET(
      new NextRequest("http://localhost:3000/api/cron/reset-demo", {
        headers: { authorization: "Bearer wrong-token" },
      }),
    );
    expect(wrong.status).toBe(401);
    expect(resetMock).not.toHaveBeenCalled();
  });

  it("resets the demo store and revalidates cache tags when authorized", async () => {
    resetMock.mockResolvedValueOnce({
      preservedDemoUsers: 6,
      deletedUsers: 3,
      productsRestored: 32,
      inventoryItemsRestored: 17,
      tablesRestored: 8,
    });
    const req = new NextRequest("http://localhost:3000/api/cron/reset-demo", {
      headers: { authorization: "Bearer super-secret-cron-token" },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      summary: {
        preservedDemoUsers: 6,
        deletedUsers: 3,
        productsRestored: 32,
        inventoryItemsRestored: 17,
        tablesRestored: 8,
      },
    });
    expect(resetMock).toHaveBeenCalledWith(expect.anything(), "demo-password-123");
    expect(revalidateTagMock).toHaveBeenCalledWith("menu", "max");
    expect(revalidateTagMock).toHaveBeenCalledWith("store-settings", "max");
  });
});
