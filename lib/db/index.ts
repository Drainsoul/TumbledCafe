import { PGlite } from "@electric-sql/pglite";
import { Pool } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";

/**
 * Any Drizzle Postgres database with our schema: Neon in the app, PGlite locally and in tests.
 * Services take a `Db` so they can run against either.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** The transaction handle passed to `db.transaction(async (tx) => ...)`. */
export type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const PGLITE_PREFIX = "pglite:";

// One connection per server process, not per module copy: Next.js can load this module more than
// once (route handlers and server actions are bundled separately in dev), and two PGlite instances
// on the same folder would each keep their own copy of the data.
const shared = globalThis as typeof globalThis & { __tumbledDb?: Db };

/** True when DATABASE_URL points at a local embedded database (`pglite:./.pglite`). */
export function isLocalPglite(url = process.env.DATABASE_URL): boolean {
  return url?.startsWith(PGLITE_PREFIX) ?? false;
}

/** Open a database from a connection string. Used by the app and by the migrate script. */
export function openDb(connectionString: string): { db: Db; close: () => Promise<void> } {
  if (isLocalPglite(connectionString)) {
    const dataDir = connectionString.slice(PGLITE_PREFIX.length) || undefined;
    const client = new PGlite(dataDir);
    return { db: drizzlePglite({ client, schema }) as unknown as Db, close: () => client.close() };
  }
  // Neon over WebSockets (Pool driver), not HTTP: money and stock changes need
  // interactive transactions with row locks.
  const pool = new Pool({ connectionString });
  return { db: drizzleNeon({ client: pool, schema }) as unknown as Db, close: () => pool.end() };
}

/** The app's shared database connection. */
export function getDb(): Db {
  if (shared.__tumbledDb) return shared.__tumbledDb;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and add your Neon connection string (or pglite:./.pglite for local development).",
    );
  }
  shared.__tumbledDb = openDb(connectionString).db;
  return shared.__tumbledDb;
}

export { schema };
