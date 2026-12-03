"use client";

import { useId } from "react";
import { Bike, ShoppingBag, Store } from "lucide-react";
import type { OrderMode } from "@/lib/store";
import { cn } from "@/lib/utils";

export type ModeOption = { mode: OrderMode; label: string; detail: string; disabledReason?: string };

const ICONS = { delivery: Bike, pickup: ShoppingBag, "in-store": Store } as const;

/** Delivery / Pickup / In-store as radio cards: a <label> wrapping a native radio (MASTER.md). */
export function FulfillmentChoice({
  options,
  value,
  onChange,
  errorId,
}: {
  options: ModeOption[];
  value: OrderMode;
  onChange: (mode: OrderMode) => void;
  errorId?: string;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={errorId}>
      <legend className="mb-3 font-heading text-2xl">How you&apos;ll get it</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((o) => {
          const Icon = ICONS[o.mode];
          const disabled = Boolean(o.disabledReason);
          const reasonId = `${name}-${o.mode}-reason`;
          return (
            <label
              key={o.mode}
              className={cn(
                "flex min-h-11 cursor-pointer flex-col gap-1 rounded-lg border-2 border-input bg-card p-4 transition-colors duration-200",
                "has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                disabled ? "cursor-not-allowed opacity-70" : "hover:border-primary/60",
              )}
            >
              <span className="flex items-center gap-2 font-extrabold">
                <input
                  type="radio"
                  name={name}
                  value={o.mode}
                  checked={value === o.mode}
                  disabled={disabled}
                  onChange={() => onChange(o.mode)}
                  aria-describedby={disabled ? reasonId : undefined}
                  className="size-5 accent-primary"
                />
                <Icon className="size-5 text-primary" aria-hidden="true" />
                {o.label}
              </span>
              <span className="text-sm text-muted-foreground">{o.detail}</span>
              {disabled && (
                <span id={reasonId} className="text-sm font-semibold text-foreground">
                  {o.disabledReason}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
