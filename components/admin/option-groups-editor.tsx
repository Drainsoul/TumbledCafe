"use client";

import { useId } from "react";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  blankGroup,
  blankOption,
  setDefaultOption,
  setGroupMode,
  type EditorGroup,
  type EditorOption,
} from "@/lib/catalog/option-editor";

export { fromEditorGroups, toEditorGroups, type EditorGroup } from "@/lib/catalog/option-editor";

/** Edits a product's option groups (Size, Milk, Sweetness…) as a list of fieldsets. */
export function OptionGroupsEditor({
  groups,
  onChange,
  errors,
}: {
  groups: EditorGroup[];
  onChange: (groups: EditorGroup[]) => void;
  errors?: Record<number, string[]>;
}) {
  const baseId = useId();
  const update = (index: number, patch: Partial<EditorGroup>) =>
    onChange(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  const updateOption = (gi: number, oi: number, patch: Partial<EditorOption>) =>
    update(gi, { options: groups[gi].options.map((o, i) => (i === oi ? { ...o, ...patch } : o)) });

  return (
    <div className="flex flex-col gap-4">
      {errors?.[-1]?.map((message) => (
        <ErrorLine key={message} message={message} />
      ))}
      {groups.length === 0 && <p className="text-sm text-muted-foreground">No options. Customers order this item as it is.</p>}
      {groups.map((group, gi) => {
        const gid = `${baseId}-g${gi}`;
        const singleChoice = group.mode !== "multi";
        return (
          <fieldset key={group.key} className="flex flex-col gap-4 rounded-md border border-border p-4">
            <legend className="px-1 text-sm font-extrabold">Option group {gi + 1}</legend>
            {errors?.[gi]?.map((message) => (
              <ErrorLine key={message} message={message} />
            ))}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${gid}-name`} className="text-sm font-bold">
                Group name
              </Label>
              <Input
                id={`${gid}-name`}
                value={group.name}
                maxLength={40}
                placeholder="e.g. Size"
                onChange={(e) => update(gi, { name: e.target.value })}
              />
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-bold">Customers can</legend>
              {(
                [
                  ["required", "Pick one (required)"],
                  ["optional", "Pick one (optional)"],
                  ["multi", "Pick up to…"],
                ] as const
              ).map(([mode, text]) => (
                <label key={mode} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
                  <input
                    type="radio"
                    name={`${gid}-mode`}
                    checked={group.mode === mode}
                    onChange={() => onChange(groups.map((g, i) => (i === gi ? setGroupMode(g, mode) : g)))}
                    className="size-5 accent-primary"
                  />
                  {text}
                  {mode === "multi" && group.mode === "multi" && (
                    <Input
                      type="number"
                      inputMode="numeric"
                      aria-label="Most choices allowed"
                      min={1}
                      max={10}
                      value={group.max}
                      onChange={(e) => update(gi, { max: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })}
                      className="w-24"
                    />
                  )}
                </label>
              ))}
            </fieldset>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold">Options</p>
              {group.mode === "optional" && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input
                    type="radio"
                    name={`${gid}-default`}
                    checked={group.options.every((o) => !o.isDefault)}
                    onChange={() => onChange(groups.map((g, i) => (i === gi ? setDefaultOption(g, null, true) : g)))}
                    className="size-5 accent-primary"
                  />
                  No default (customers start with nothing chosen)
                </label>
              )}
              {group.options.map((option, oi) => {
                const oid = `${gid}-o${oi}`;
                return (
                  <div key={option.key} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_9rem_auto_auto]">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`${oid}-name`} className="text-xs font-bold text-muted-foreground">
                        Option {oi + 1} name
                      </Label>
                      <Input
                        id={`${oid}-name`}
                        value={option.name}
                        maxLength={40}
                        placeholder="e.g. 16 oz"
                        onChange={(e) => updateOption(gi, oi, { name: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`${oid}-price`} className="text-xs font-bold text-muted-foreground">
                        Extra price (₱)
                      </Label>
                      <Input
                        id={`${oid}-price`}
                        inputMode="decimal"
                        value={option.priceDelta}
                        onChange={(e) => updateOption(gi, oi, { priceDelta: e.target.value })}
                      />
                    </div>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type={singleChoice ? "radio" : "checkbox"}
                        name={`${gid}-default`}
                        checked={option.isDefault}
                        onChange={(e) => onChange(groups.map((g, i) => (i === gi ? setDefaultOption(g, oi, e.target.checked) : g)))}
                        className="size-5 accent-primary"
                      />
                      Default
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove option ${oi + 1}${option.name ? ` (${option.name})` : ""}`}
                      disabled={group.options.length === 1}
                      onClick={() => update(gi, { options: group.options.filter((_, i) => i !== oi) })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                );
              })}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={group.options.length >= 12}
                  onClick={() => update(gi, { options: [...group.options, blankOption()] })}
                >
                  <Plus aria-hidden="true" />
                  Add option
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange(groups.filter((_, i) => i !== gi))}>
                  <Trash2 aria-hidden="true" />
                  Remove group {gi + 1}
                </Button>
              </div>
            </div>
          </fieldset>
        );
      })}
      <Button type="button" variant="secondary" className="self-start" disabled={groups.length >= 6} onClick={() => onChange([...groups, blankGroup()])}>
        <Plus aria-hidden="true" />
        Add option group
      </Button>
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
      <span>{message}</span>
    </p>
  );
}
