import { config } from "dotenv";

/** Load .env.local first (local secrets), then .env. Works the same on Windows and Linux. */
config({ path: ".env.local", quiet: true });
config({ quiet: true });
