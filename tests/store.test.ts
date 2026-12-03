import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { cafeTables, storeSettings } from "@/lib/db/schema";
import {
  DEFAULT_HOURS,
  ensureSeedTables,
  ensureStoreSettings,
  findActiveTableByToken,
  getStoreSettings,
  randomToken,
} from "@/lib/services/store";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close();
});

describe("store settings", () => {
  it("ensureStoreSettings is safe to run twice", async () => {
    await ensureStoreSettings(db);
    await ensureStoreSettings(db);
    expect(await db.select().from(storeSettings)).toHaveLength(1);
  });

  it("getStoreSettings returns the defaults on an empty database without writing", async () => {
    const settings = await getStoreSettings(db);
    expect(settings.deliveryFeeCents).toBe(4900);
    expect(settings.timezone).toBe("Asia/Manila");
    expect(settings.hours).toEqual(DEFAULT_HOURS);
    expect(settings.hours).toHaveLength(7);
    expect(settings.hours.every((h) => h?.open === "07:00" && h.close === "21:00")).toBe(true);
    expect(await db.select().from(storeSettings)).toHaveLength(0);
  });

  it("getStoreSettings reads the stored row", async () => {
    await ensureStoreSettings(db);
    await db.update(storeSettings).set({ deliveryFeeCents: 3900 }).where(eq(storeSettings.id, 1));
    expect((await getStoreSettings(db)).deliveryFeeCents).toBe(3900);
  });
});

describe("cafe tables", () => {
  it("creates tables 1 to 8 with unique 32-character tokens, once", async () => {
    expect(await ensureSeedTables(db)).toBe(8);
    const rows = await db.select().from(cafeTables);
    expect(rows.map((r) => r.number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(rows.map((r) => r.qrToken)).size).toBe(8);
    expect(rows.every((r) => /^[A-Za-z0-9_-]{32}$/.test(r.qrToken))).toBe(true);
    expect(await ensureSeedTables(db)).toBe(0);
  });

  it("finds only active tables by token", async () => {
    await ensureSeedTables(db, 2);
    const [one, two] = await db.select().from(cafeTables).orderBy(cafeTables.number);
    await db.update(cafeTables).set({ isActive: false }).where(eq(cafeTables.id, two.id));
    expect((await findActiveTableByToken(db, one.qrToken))?.number).toBe(1);
    expect(await findActiveTableByToken(db, two.qrToken)).toBeNull();
    expect(await findActiveTableByToken(db, "nope")).toBeNull();
  });

  it("randomToken is URL-safe and the requested length", () => {
    const token = randomToken(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(randomToken(32)).not.toBe(token);
  });
});
