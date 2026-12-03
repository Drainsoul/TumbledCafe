import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db";
import type { StoreSettings } from "@/lib/db/schema";
import { getStoreSettings } from "@/lib/services/store";

/** Store settings for pages, cached and tagged "store-settings" (the M7 settings editor will update the tag). */
export async function getCachedStoreSettings(): Promise<StoreSettings> {
  "use cache";
  cacheTag("store-settings");
  cacheLife("hours");
  return getStoreSettings(getDb());
}
