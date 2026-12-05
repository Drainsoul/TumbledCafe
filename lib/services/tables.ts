import { asc, desc, eq, max } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { cafeTables, type CafeTable } from "@/lib/db/schema";
import { isUniqueViolation } from "./errors";
import { randomToken } from "./store";

const TOKEN_LENGTH = 32;

/** Every table, active ones first, then by number. */
export function listTables(db: Db): Promise<CafeTable[]> {
  return db.select().from(cafeTables).orderBy(desc(cafeTables.isActive), asc(cafeTables.number));
}

/** Add the next table number with its own QR token. Retries once if another add took the number. */
export async function addTable(db: Db): Promise<CafeTable> {
  for (let attempt = 0; ; attempt++) {
    const [{ top }] = await db.select({ top: max(cafeTables.number) }).from(cafeTables);
    try {
      const [row] = await db
        .insert(cafeTables)
        .values({ number: (top ?? 0) + 1, qrToken: randomToken(TOKEN_LENGTH) })
        .returning();
      return row;
    } catch (error) {
      if (attempt > 0 || !isUniqueViolation(error)) throw error;
    }
  }
}

export async function setTableActive(db: Db, id: string, active: boolean): Promise<CafeTable | null> {
  const [row] = await db.update(cafeTables).set({ isActive: active }).where(eq(cafeTables.id, id)).returning();
  return row ?? null;
}

/** Give a table a new QR token. The old printed code stops working at once. */
export async function rotateTableToken(db: Db, id: string): Promise<CafeTable | null> {
  const [row] = await db.update(cafeTables).set({ qrToken: randomToken(TOKEN_LENGTH) }).where(eq(cafeTables.id, id)).returning();
  return row ?? null;
}
