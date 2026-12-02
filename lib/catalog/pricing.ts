/** Option rules and price math shared by the product dialog and checkout (M4 re-prices on the server). */

export type MenuOption = { id: string; name: string; priceDeltaCents: number; isDefault: boolean };

export type MenuOptionGroup = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: MenuOption[];
};

export type PriceResult =
  | { ok: true; unitPriceCents: number; summary: string }
  | { ok: false; error: string };

/** Check a set of chosen option ids against the product's groups and price one unit. */
export function priceSelection(basePriceCents: number, groups: MenuOptionGroup[], selectedOptionIds: string[]): PriceResult {
  const selected = new Set(selectedOptionIds);
  const known = new Set(groups.flatMap((g) => g.options.map((o) => o.id)));
  if (selectedOptionIds.some((id) => !known.has(id))) {
    return { ok: false, error: "One of the chosen options isn't available for this item any more." };
  }

  let unitPriceCents = basePriceCents;
  const names: string[] = [];
  for (const group of groups) {
    const chosen = group.options.filter((o) => selected.has(o.id));
    if (chosen.length < group.minSelect) {
      return {
        ok: false,
        error: group.minSelect === 1 ? `Choose an option for ${group.name}.` : `Choose at least ${group.minSelect} for ${group.name}.`,
      };
    }
    if (chosen.length > group.maxSelect) {
      return {
        ok: false,
        error: group.maxSelect === 1 ? `Choose only one option for ${group.name}.` : `Choose up to ${group.maxSelect} for ${group.name}.`,
      };
    }
    for (const option of chosen) {
      unitPriceCents += option.priceDeltaCents;
      names.push(option.name);
    }
  }
  return { ok: true, unitPriceCents, summary: names.join(", ") };
}

/** The starting selection: options marked as defaults, else the first option of each required group. */
export function defaultSelection(groups: MenuOptionGroup[]): string[] {
  return groups.flatMap((group) => {
    const defaults = group.options.filter((o) => o.isDefault).slice(0, group.maxSelect);
    if (defaults.length) return defaults.map((o) => o.id);
    return group.minSelect >= 1 ? group.options.slice(0, group.minSelect).map((o) => o.id) : [];
  });
}
