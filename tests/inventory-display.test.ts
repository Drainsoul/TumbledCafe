import { describe, expect, it } from "vitest";
import {
  REASON_LABELS,
  formatDelta,
  movementTitle,
  movementToast,
  restockSummary,
  savedNotice,
} from "@/lib/inventory/display";
import type { InventoryRow } from "@/lib/services/inventory";

const row = (name: string, status: InventoryRow["status"], qtyOnHand = 100): InventoryRow => ({
  id: name,
  name,
  unit: "ml",
  qtyOnHand,
  lowStockThreshold: 200,
  status,
  usedIn: 0,
});

describe("movementTitle", () => {
  it("names the action and the item", () => {
    expect(movementTitle("restock", "Oat milk")).toBe("Restock Oat milk");
    expect(movementTitle("adjust", "Oat milk")).toBe("Count Oat milk");
    expect(movementTitle("waste", "Oat milk")).toBe("Record waste: Oat milk");
  });
});

describe("movementToast", () => {
  it("states the new on-hand amount with its unit", () => {
    expect(movementToast("Oat milk", 1300, "ml")).toBe("Oat milk: 1,300 ml on hand.");
    expect(movementToast("Croissant", 1, "pc")).toBe("Croissant: 1 pc on hand.");
  });
});

describe("formatDelta", () => {
  it("signs the change and keeps the unit", () => {
    expect(formatDelta(500, "ml")).toBe("+500 ml");
    expect(formatDelta(-1400, "ml")).toBe("−1,400 ml");
    expect(formatDelta(0, "g")).toBe("0 g");
    expect(formatDelta(-3, "pc")).toBe("−3 pcs");
  });
});

describe("REASON_LABELS", () => {
  it("has a readable label for every reason", () => {
    expect(REASON_LABELS).toEqual({ restock: "Restock", order: "Order", cancel: "Order cancelled", adjust: "Count", waste: "Waste" });
  });
});

describe("restockSummary", () => {
  it("counts low and out items and lists the first five", () => {
    const rows = [
      row("A", "low"),
      row("B", "ok"),
      row("C", "out", 0),
      row("D", "low"),
      row("E", "low"),
      row("F", "low"),
      row("G", "low"),
    ];
    const summary = restockSummary(rows);
    expect(summary.count).toBe(6);
    expect(summary.shown.map((r) => r.name)).toEqual(["A", "C", "D", "E", "F"]);
  });
  it("is empty when everything is stocked", () => {
    expect(restockSummary([row("A", "ok")])).toEqual({ count: 0, shown: [] });
  });
});

describe("savedNotice", () => {
  it("names what was saved from the page it lands on", () => {
    expect(savedNotice("/admin/inventory")).toBe("Item saved.");
    expect(savedNotice("/admin/products")).toBe("Product saved.");
    expect(savedNotice("/admin/inventory-old")).toBe("Product saved.");
  });
});
