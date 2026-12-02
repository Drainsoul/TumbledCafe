import "./env";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { isLocalPglite, openDb } from "../lib/db";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  const { db, close } = openDb(url);
  try {
    const config = { migrationsFolder: "drizzle" };
    // The two migrators take their own driver's database type; both run the same SQL files.
    if (isLocalPglite(url)) await migratePglite(db as never, config);
    else await migrateNeon(db as never, config);
    console.log(`Migrations applied (${isLocalPglite(url) ? "local PGlite" : "Neon"}).`);
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
