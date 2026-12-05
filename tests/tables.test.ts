import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { placeOrder } from "@/lib/services/checkout";
import { findActiveTableByToken } from "@/lib/services/store";
import { addTable, listTables, rotateTableToken, setTableActive } from "@/lib/services/tables";
import { qrSvg, siteOrigin, tableUrl } from "@/lib/tables/qr";
import { checkoutInputSchema } from "@/lib/validation/checkout";
import { ENSAYMADA_CENTS, NINE_AM, setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  cafe = await setupCafe(db);
});
afterEach(async () => {
  await close();
});

const guestOrder = (tableToken: string) =>
  placeOrder(
    db,
    checkoutInputSchema.parse({
      lines: cafe.line(),
      fulfillment: "table",
      tableToken,
      guestName: "Ana",
      expectedTotalCents: ENSAYMADA_CENTS,
      clientRequestId: crypto.randomUUID(),
    }),
    null,
    NINE_AM,
  );

describe("tables", () => {
  it("adds the next table number with a fresh token", async () => {
    const table = await addTable(db);
    expect(table.number).toBe(4);
    expect(table.qrToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(table.isActive).toBe(true);
    expect((await listTables(db)).map((t) => t.number)).toEqual([1, 2, 3, 4]);
  });

  it("rotating the token retires the old link", async () => {
    const before = cafe.tables[0];
    const rotated = await rotateTableToken(db, before.id);
    expect(rotated?.qrToken).not.toBe(before.qrToken);
    expect(await findActiveTableByToken(db, before.qrToken)).toBeNull();
    expect((await findActiveTableByToken(db, rotated!.qrToken))?.id).toBe(before.id);

    const old = await guestOrder(before.qrToken);
    const fresh = await guestOrder(rotated!.qrToken);
    expect(old.ok).toBe(false);
    expect(!old.ok && old.problems[0].field).toBe("fulfillment");
    expect(fresh.ok).toBe(true);
  });

  it("a deactivated table's link stops working, and reactivating restores it", async () => {
    const table = cafe.tables[1];
    expect((await setTableActive(db, table.id, false))?.isActive).toBe(false);
    expect(await findActiveTableByToken(db, table.qrToken)).toBeNull();
    expect((await listTables(db)).map((t) => [t.number, t.isActive])).toEqual([
      [1, true],
      [3, true],
      [2, false],
    ]);
    await setTableActive(db, table.id, true);
    expect((await findActiveTableByToken(db, table.qrToken))?.id).toBe(table.id);
  });

  it("returns null for an unknown table", async () => {
    expect(await rotateTableToken(db, crypto.randomUUID())).toBeNull();
    expect(await setTableActive(db, crypto.randomUUID(), false)).toBeNull();
  });
});

describe("QR helpers", () => {
  it("builds the table link from the site origin", () => {
    expect(tableUrl("http://localhost:3000/", "abc")).toBe("http://localhost:3000/t/abc");
    expect(tableUrl("https://cafe.example", "abc")).toBe("https://cafe.example/t/abc");
  });

  it("takes only the origin from AUTH_URL, even when it carries a path", () => {
    expect(siteOrigin("https://cafe.example/api/auth", "evil.example", "http")).toBe("https://cafe.example");
    expect(siteOrigin("https://cafe.example/", null, null)).toBe("https://cafe.example");
  });

  it("falls back to the request host without AUTH_URL", () => {
    expect(siteOrigin(undefined, "192.168.1.20:3000", null)).toBe("http://192.168.1.20:3000");
    expect(siteOrigin(undefined, "cafe.vercel.app", "https")).toBe("https://cafe.vercel.app");
    expect(siteOrigin("", "localhost:3000", null)).toBe("http://localhost:3000");
  });

  it("renders an SVG", async () => {
    const svg = await qrSvg("http://localhost:3000/t/abc");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("viewBox");
  });
});
