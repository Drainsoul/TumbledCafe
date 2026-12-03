import type { StockUnit } from "@/lib/db/schema";

export const UNIT_OPTIONS: { value: StockUnit; label: string }[] = [
  { value: "g", label: "Grams (g)" },
  { value: "ml", label: "Millilitres (ml)" },
  { value: "pc", label: "Pieces (pcs)" },
];

/** A quantity with its unit, like "1,250 g" or "3 pcs". */
export function formatQty(qty: number, unit: StockUnit): string {
  const text = qty.toLocaleString("en-PH");
  if (unit === "pc") return `${text} ${qty === 1 ? "pc" : "pcs"}`;
  return `${text} ${unit}`;
}
