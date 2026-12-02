import { describe, expect, it } from "vitest";
import { blankGroup, fromEditorGroups, setDefaultOption, setGroupMode, type EditorGroup } from "@/lib/catalog/option-editor";

const group = (over: Partial<EditorGroup> = {}): EditorGroup => ({
  key: "g",
  name: "Add-ons",
  mode: "multi",
  max: 2,
  options: [
    { key: "a", name: "Extra shot", priceDelta: "30", isDefault: true },
    { key: "b", name: "Syrup", priceDelta: "20", isDefault: true },
  ],
  ...over,
});

describe("option editor rules", () => {
  it("starts a new group with no default, so nothing paid is preselected", () => {
    expect(blankGroup().options.every((o) => !o.isDefault)).toBe(true);
  });

  it("keeps at most one default when a group becomes pick-one", () => {
    const optional = setGroupMode(group(), "optional");
    expect(optional.mode).toBe("optional");
    expect(optional.options.filter((o) => o.isDefault).map((o) => o.key)).toEqual(["a"]);
  });

  it("makes a pick-one default exclusive, and lets it be cleared", () => {
    const g = group({ mode: "optional", options: group().options.map((o) => ({ ...o, isDefault: false })) });
    const withB = setDefaultOption(g, 1, true);
    expect(withB.options.map((o) => o.isDefault)).toEqual([false, true]);
    const withA = setDefaultOption(withB, 0, true);
    expect(withA.options.map((o) => o.isDefault)).toEqual([true, false]);
    expect(setDefaultOption(withA, null, true).options.every((o) => !o.isDefault)).toBe(true);
  });

  it("toggles defaults independently in pick-up-to groups", () => {
    expect(setDefaultOption(group(), 0, false).options.map((o) => o.isDefault)).toEqual([false, true]);
  });

  it("saves an optional group without a default as having none", () => {
    const [saved] = fromEditorGroups([setDefaultOption(group({ mode: "optional" }), null, true)]);
    expect(saved).toMatchObject({ minSelect: 0, maxSelect: 1 });
    expect(saved.options.some((o) => o.isDefault)).toBe(false);
  });
});
