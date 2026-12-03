"use client";

import { useId } from "react";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { TextField } from "@/components/forms/text-field";
import type { StockUnit } from "@/lib/db/schema";
import { AMOUNT_PATTERN, unitSuffix } from "@/lib/inventory/units";

export type RecipeItem = { id: string; name: string; unit: StockUnit };
export type RecipeRow = { key: string; itemId: string; qtyPerUnit: string };

let rowCounter = 0;
const nextKey = () => `r${++rowCounter}`;

export function toRecipeRows(recipe: { itemId: string; qtyPerUnit: string }[]): RecipeRow[] {
  return recipe.map((r) => ({ key: nextKey(), ...r }));
}

export function fromRecipeRows(rows: RecipeRow[]): { itemId: string; qtyPerUnit: string }[] {
  return rows.map(({ itemId, qtyPerUnit }) => ({ itemId, qtyPerUnit }));
}

/** Edits what one unit of a product uses from stock, as a list of ingredient rows. */
export function RecipeEditor({
  rows,
  onChange,
  items,
  errors,
}: {
  rows: RecipeRow[];
  onChange: (rows: RecipeRow[]) => void;
  items: RecipeItem[];
  errors?: string[];
}) {
  const baseId = useId();
  const update = (index: number, patch: Partial<RecipeRow>) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const itemById = new Map(items.map((i) => [i.id, i]));

  return (
    <div className="flex flex-col gap-4">
      {errors && errors.length > 0 && (
        <div className="flex flex-col gap-1">
          {errors.map((message) => (
            <p key={message} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
              <span>{message}</span>
            </p>
          ))}
        </div>
      )}
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">No ingredients. Stock isn&apos;t tracked for this product.</p>
      )}
      {rows.map((row, i) => {
        const rid = `${baseId}-r${i}`;
        const item = itemById.get(row.itemId);
        return (
          <div key={row.key} className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[1fr_11rem_auto]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${rid}-item`} className="text-sm font-bold">
                Ingredient {i + 1}
              </Label>
              <select
                id={`${rid}-item`}
                value={row.itemId}
                onChange={(e) => update(i, { itemId: e.target.value })}
                className="h-11 rounded-full border border-input bg-card px-4 text-base"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name}
                  </option>
                ))}
              </select>
            </div>
            <TextField
              id={`${rid}-qty`}
              name={`${rid}-qty`}
              label="Amount per unit"
              suffix={item ? unitSuffix(item.unit) : undefined}
              inputMode="numeric"
              autoComplete="off"
              required
              pattern={AMOUNT_PATTERN}
              value={row.qtyPerUnit}
              onChange={(e) => update(i, { qtyPerUnit: e.target.value })}
              errorText="Use a whole number, like 30."
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sm:mt-[26px]"
              aria-label={`Remove ${item?.name ?? `ingredient ${i + 1}`}`}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        );
      })}
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        disabled={items.length === 0 || rows.length >= items.length}
        onClick={() => {
          const used = new Set(rows.map((r) => r.itemId));
          const next = items.find((it) => !used.has(it.id));
          if (next) onChange([...rows, { key: nextKey(), itemId: next.id, qtyPerUnit: "" }]);
        }}
      >
        <Plus aria-hidden="true" />
        Add ingredient
      </Button>
      {items.length === 0 && <p className="text-sm text-muted-foreground">Add items in Inventory first.</p>}
    </div>
  );
}
