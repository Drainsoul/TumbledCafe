import "./env";
import { getDb } from "../lib/db";
import { resetDemoStore } from "../lib/services/demo-reset";

async function main() {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("Set SEED_DEMO_PASSWORD (8+ characters) in .env.local before resetting the demo store.");
  }
  const summary = await resetDemoStore(getDb(), password);
  console.log("Demo reset complete:", summary);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
