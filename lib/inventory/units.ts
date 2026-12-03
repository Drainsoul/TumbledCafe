import type { StockUnit } from "@/lib/db/schema";

export const UNIT_OPTIONS: { value: StockUnit; label: string }[] = [
  { value: "g", label: "Grams (g)" },
  { value: "ml", label: "Millilitres (ml)" },
  { value: "pc", label: "Pieces (pcs)" },
];

/** The unit as shown after an input ("pcs" for pieces). */
export function unitSuffix(unit: StockUnit): string {
  return unit === "pc" ? "pcs" : unit;
}

/** HTML `pattern` for a whole-number amount (commas and spaces allowed). */
export const AMOUNT_PATTERN = "\\s*[0-9][0-9,]*\\s*";

/** A quantity with its unit, like "1,250 g" or "3 pcs". */
export function formatQty(qty: number, unit: StockUnit): string {
  const text = qty.toLocaleString("en-PH");
  if (unit === "pc") return `${text} ${qty === 1 ? "pc" : "pcs"}`;
  return `${text} ${unit}`;
}
