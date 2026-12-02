import type { ProductFormValues } from "@/lib/validation/catalog";

/** State rules for the admin option-groups editor, kept free of React so they can be tested. */

export type OptionMode = "required" | "optional" | "multi";
export type EditorOption = { key: string; name: string; priceDelta: string; isDefault: boolean };
export type EditorGroup = { key: string; name: string; mode: OptionMode; max: number; options: EditorOption[] };

const newKey = () => crypto.randomUUID();

export const blankOption = (): EditorOption => ({ key: newKey(), name: "", priceDelta: "0", isDefault: false });

/** New groups start with no default, so nothing (especially a paid extra) is preselected for customers. */
export const blankGroup = (): EditorGroup => ({ key: newKey(), name: "", mode: "required", max: 2, options: [blankOption()] });

/** Switching to a pick-one mode keeps only the first default. */
export function setGroupMode(group: EditorGroup, mode: OptionMode): EditorGroup {
  if (mode === "multi") return { ...group, mode };
  let kept = false;
  return {
    ...group,
    mode,
    options: group.options.map((o) => {
      const isDefault = o.isDefault && !kept;
      if (isDefault) kept = true;
      return { ...o, isDefault };
    }),
  };
}

/**
 * Set or clear a default. In pick-one groups a default is exclusive, and `null` means "no default".
 * In pick-up-to groups each option toggles on its own.
 */
export function setDefaultOption(group: EditorGroup, index: number | null, on: boolean): EditorGroup {
  if (group.mode === "multi") {
    return { ...group, options: group.options.map((o, i) => (i === index ? { ...o, isDefault: on } : o)) };
  }
  return { ...group, options: group.options.map((o, i) => ({ ...o, isDefault: index !== null && i === index && on })) };
}

export function toEditorGroups(groups: ProductFormValues["optionGroups"]): EditorGroup[] {
  return groups.map((g) => ({
    key: newKey(),
    name: g.name,
    mode: g.minSelect === 1 && g.maxSelect === 1 ? "required" : g.maxSelect === 1 ? "optional" : "multi",
    max: g.maxSelect,
    options: g.options.map((o) => ({ key: newKey(), name: o.name, priceDelta: o.priceDelta, isDefault: o.isDefault })),
  }));
}

export function fromEditorGroups(groups: EditorGroup[]): ProductFormValues["optionGroups"] {
  return groups.map((g) => ({
    name: g.name,
    minSelect: g.mode === "required" ? 1 : 0,
    maxSelect: g.mode === "multi" ? g.max : 1,
    options: g.options.map(({ name, priceDelta, isDefault }) => ({ name, priceDelta: priceDelta.trim() || "0", isDefault })),
  }));
}
