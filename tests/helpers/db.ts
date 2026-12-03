import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/lib/db";
import * as schema from "@/lib/db/schema";

/** A fresh in-memory Postgres (PGlite) with every migration applied. No Neon account needed. */
export async function createTestDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db: db as unknown as Db, close: () => client.close() };
}

/** The name of the database constraint a write broke, or null when it succeeded or failed for another reason. */
export async function violatedConstraint(write: Promise<unknown>): Promise<string | null> {
  try {
    await write;
    return null;
  } catch (error) {
    let current: unknown = error;
    for (let depth = 0; current && depth < 5; depth++) {
      const constraint = (current as { constraint?: unknown }).constraint;
      if (typeof constraint === "string") return constraint;
      current = (current as { cause?: unknown }).cause;
    }
    return null;
  }
}
