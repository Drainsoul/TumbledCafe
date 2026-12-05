import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbTx } from "@/lib/db";
import { cafeTables, storeSettings, type CafeTable, type DayHours, type StoreSettings } from "@/lib/db/schema";
import type { StoreSettingsInput } from "@/lib/validation/settings";

const day = (): DayHours => ({ open: "07:00", close: "21:00" });

/** Open 7:00 AM to 9:00 PM every day, Sunday first. */
export const DEFAULT_HOURS: DayHours[] = Array.from({ length: 7 }, day);

const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
  timezone: "Asia/Manila",
  hours: DEFAULT_HOURS,
  slotMinutes: 15,
  prepLeadMinutes: 30,
  daysAhead: 2,
  maxOrdersPerSlot: 10,
  deliveryFeeCents: 4900,
  isAcceptingOrders: true,
  updatedAt: new Date(0),
};

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hoursSchema = z.array(z.object({ open: time, close: time }).nullable()).length(7);

/** Create the settings row with the defaults if it doesn't exist yet. */
export async function ensureStoreSettings(db: Db | DbTx): Promise<void> {
  await db.insert(storeSettings).values({ id: 1, hours: DEFAULT_HOURS }).onConflictDoNothing();
}

/** The store's settings, or the defaults when the row hasn't been created. Never writes. */
export async function getStoreSettings(db: Db | DbTx): Promise<StoreSettings> {
  const [row] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
  if (!row) return { ...DEFAULT_SETTINGS, hours: DEFAULT_HOURS.map((h) => (h ? { ...h } : h)) };
  const hours = hoursSchema.safeParse(row.hours);
  return { ...row, hours: hours.success ? hours.data : DEFAULT_HOURS };
}

/** Save the settings a manager edited. Locks the row, so checkouts reading it wait for the change. */
export async function updateStoreSettings(db: Db, input: StoreSettingsInput): Promise<StoreSettings> {
  return db.transaction(async (tx) => {
    await ensureStoreSettings(tx);
    await tx.select({ id: storeSettings.id }).from(storeSettings).where(eq(storeSettings.id, 1)).for("update");
    await tx.update(storeSettings).set(input).where(eq(storeSettings.id, 1));
    return getStoreSettings(tx);
  });
}

/** A random URL-safe token (A–Z, a–z, 0–9, "-" and "_") of exactly `length` characters. */
export function randomToken(length: number): string {
  return randomBytes(Math.ceil((length * 3) / 4) + 1)
    .toString("base64url")
    .slice(0, length);
}

/** Create any missing tables numbered 1..count, each with its own QR token. Returns how many were added. */
export async function ensureSeedTables(db: Db, count = 8): Promise<number> {
  const existing = new Set((await db.select({ number: cafeTables.number }).from(cafeTables)).map((t) => t.number));
  const missing = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !existing.has(n));
  if (missing.length) {
    await db.insert(cafeTables).values(missing.map((number) => ({ number, qrToken: randomToken(32) })));
  }
  return missing.length;
}

export async function findActiveTableByToken(db: Db | DbTx, token: string): Promise<CafeTable | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const [row] = await db
    .select()
    .from(cafeTables)
    .where(and(eq(cafeTables.qrToken, token), eq(cafeTables.isActive, true)))
    .limit(1);
  return row ?? null;
}

export async function listActiveTables(db: Db): Promise<CafeTable[]> {
  return db.select().from(cafeTables).where(eq(cafeTables.isActive, true)).orderBy(cafeTables.number);
}
