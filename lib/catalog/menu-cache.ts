import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db";
import { listMenu, type MenuCategory } from "@/lib/services/catalog";

/**
 * The public menu, cached and tagged "menu". Every catalog change in Admin calls updateTag("menu"),
 * so customers see edits on their next page load.
 */
export async function getMenu(): Promise<MenuCategory[]> {
  "use cache";
  cacheTag("menu");
  cacheLife("hours");
  return listMenu(getDb());
}
