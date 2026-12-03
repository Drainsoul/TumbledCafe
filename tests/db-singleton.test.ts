import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Next.js can load lib/db more than once in one server process (route handlers and server actions
 * are bundled separately in dev). Two PGlite instances on one folder each keep their own copy of
 * the data, so the connection must be one per process, not one per module copy.
 */
describe("getDb", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete (globalThis as Record<string, unknown>).__tumbledDb;
  });

  it("returns the same connection from separately loaded copies of the module", async () => {
    vi.stubEnv("DATABASE_URL", "pglite:");
    vi.resetModules();
    const first = (await import("@/lib/db")).getDb();
    vi.resetModules();
    const second = (await import("@/lib/db")).getDb();
    expect(second).toBe(first);
  });
});
