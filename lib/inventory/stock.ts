export const MAX_STOCK_QTY = 10_000_000;
export const MAX_RECIPE_QTY = 100_000;

export type StockStatus = "ok" | "low" | "out";

export function stockStatus(qtyOnHand: number, lowStockThreshold: number): StockStatus {
  if (qtyOnHand <= 0) return "out";
  if (qtyOnHand <= lowStockThreshold) return "low";
  return "ok";
}

/** True when an item is low or out. */
export function needsRestock(status: StockStatus): boolean {
  return status !== "ok";
}

export type ProductStock = {
  /** How many units can be made from stock, or null when the product has no recipe (stock not tracked). */
  makeable: number | null;
  /** Names of ingredients that can't cover one unit, in input order. */
  shortItems: string[];
};

export function productStock(lines: { name: string; qtyPerUnit: number; qtyOnHand: number }[]): ProductStock {
  if (lines.length === 0) return { makeable: null, shortItems: [] };
  const makeable = Math.min(...lines.map((l) => Math.floor(l.qtyOnHand / l.qtyPerUnit)));
  const shortItems = lines.filter((l) => l.qtyOnHand < l.qtyPerUnit).map((l) => l.name);
  return { makeable, shortItems };
}

export function isInStock(stock: ProductStock): boolean {
  return stock.makeable === null || stock.makeable >= 1;
}
