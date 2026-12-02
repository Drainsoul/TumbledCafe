"use client";

import { useState } from "react";
import { ORDER_MODES, type OrderMode } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * Delivery / Pickup / In-store choice in the hero. The choice is kept locally for now;
 * checkout (M4) reads it to pick the fulfillment type.
 */
export function OrderModeSwitch({ className, stretch = false }: { className?: string; stretch?: boolean }) {
  const [mode, setMode] = useState<OrderMode>("pickup");
  return (
    <div role="group" aria-label="How you will get your order" className={cn("flex flex-wrap gap-2", className)}>
      {ORDER_MODES.map((m) => {
        const selected = m.id === mode;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={selected}
            onClick={() => setMode(m.id)}
            className={cn(
              "min-h-11 rounded-full border px-5 text-[15px] font-bold transition-colors duration-200",
              stretch && "flex-1",
              selected
                ? "border-hero-foreground bg-hero-foreground text-hero"
                : "border-hero-foreground/40 bg-transparent text-hero-foreground hover:border-hero-foreground",
            )}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
