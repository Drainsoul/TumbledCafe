import { z } from "zod";
import { MAX_RECIPE_QTY, MAX_STOCK_QTY } from "@/lib/inventory/stock";

const WHOLE_MESSAGE = "Use a whole number, like 500.";
const units = ["g", "ml", "pc"] as const;

/** A whole-number amount typed by a person (commas allowed), converted to a number within min..max. */
function amountText(min: number, max: number) {
  return z.string().transform((value, ctx) => {
    const digits = value.trim().replaceAll(",", "");
    if (!/^\d+$/.test(digits)) {
      ctx.addIssue({ code: "custom", message: WHOLE_MESSAGE });
      return z.NEVER;
    }
    const n = Number(digits);
    if (n < min) {
      ctx.addIssue({ code: "custom", message: `Use ${min.toLocaleString("en-US")} or more.` });
      return z.NEVER;
    }
    if (n > max) {
      ctx.addIssue({ code: "custom", message: `Use ${max.toLocaleString("en-US")} or less.` });
      return z.NEVER;
    }
    return n;
  });
}

const itemName = z.string().trim().min(1, "Enter an item name.").max(60, "Use 60 characters or fewer.");

export const itemInputSchema = z.object({
  name: itemName,
  unit: z.enum(units, "Choose a unit."),
  lowStockThreshold: amountText(0, MAX_STOCK_QTY),
  // Blank (or missing) means 0, whichever way the form was submitted.
  openingQty: z.preprocess(
    (value) => (value === undefined || (typeof value === "string" && value.trim() === "") ? "0" : value),
    amountText(0, MAX_STOCK_QTY),
  ),
});

export const itemUpdateSchema = z.object({
  name: itemName,
  lowStockThreshold: amountText(0, MAX_STOCK_QTY),
});

const note = z
  .string()
  .trim()
  .max(200, "Use 200 characters or fewer.")
  .transform((value) => (value === "" ? null : value));

export const movementInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["restock", "waste"]), amount: amountText(1, MAX_STOCK_QTY), note }),
  /** For an adjustment, amount is the counted total. */
  z.object({ kind: z.literal("adjust"), amount: amountText(0, MAX_STOCK_QTY), note }),
]);

export const recipeLineSchema = z.object({
  itemId: z.uuid("Choose an item."),
  qtyPerUnit: amountText(1, MAX_RECIPE_QTY),
});

export const recipeSchema = z
  .array(recipeLineSchema)
  .max(20, "Use 20 ingredients or fewer.")
  .refine((lines) => new Set(lines.map((l) => l.itemId)).size === lines.length, {
    message: "Each item can appear only once in a recipe.",
  });

export type ItemInput = z.output<typeof itemInputSchema>;
export type ItemUpdate = z.output<typeof itemUpdateSchema>;
export type MovementInput = z.output<typeof movementInputSchema>;
export type RecipeLine = z.output<typeof recipeLineSchema>;
