import type { StockReason, StockUnit } from "@/lib/db/schema";
import type { InventoryRow } from "@/lib/services/inventory";
import { needsRestock } from "./stock";
import { formatQty } from "./units";

/** The manager's stock actions, as `recordMovementAction` names them. */
export type MovementKind = "restock" | "adjust" | "waste";

export function movementTitle(kind: MovementKind, name: string): string {
  if (kind === "restock") return `Restock ${name}`;
  if (kind === "adjust") return `Count ${name}`;
  return `Record waste: ${name}`;
}

export function movementToast(name: string, qtyAfter: number, unit: StockUnit): string {
  return `${name}: ${formatQty(qtyAfter, unit)} on hand.`;
}

/** A stock change with its sign, like "+500 ml" or "−1,400 ml" (a true minus sign). */
export function formatDelta(delta: number, unit: StockUnit): string {
  const amount = formatQty(Math.abs(delta), unit);
  if (delta > 0) return `+${amount}`;
  if (delta < 0) return `−${amount}`;
  return amount;
}

export const REASON_LABELS: Record<StockReason, string> = {
  restock: "Restock",
  order: "Order",
  cancel: "Order cancelled",
  adjust: "Count",
  waste: "Waste",
};

/** Items that are low or out, with the first `limit` of them for the banner. */
export function restockSummary(rows: InventoryRow[], limit = 5): { count: number; shown: InventoryRow[] } {
  const needing = rows.filter((r) => needsRestock(r.status));
  return { count: needing.length, shown: needing.slice(0, limit) };
}

/** The `?saved=1` toast, worded for the page the save redirected to. */
export function savedNotice(pathname: string): string {
  return pathname === "/admin/inventory" || pathname.startsWith("/admin/inventory/") ? "Item saved." : "Product saved.";
}
