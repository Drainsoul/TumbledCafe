"use client";

import { MapPin } from "lucide-react";
import { useCheckoutPrefs } from "@/lib/checkout/store";
import { ORDER_MODES } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * Delivery / Pickup / In-store choice in the hero. The choice is saved on the device and checkout
 * starts from it. After a table QR scan, the table stays visible here (not only in the toast).
 */
export function OrderModeSwitch({ className, stretch = false }: { className?: string; stretch?: boolean }) {
  const { mode, setMode, table, clearTable } = useCheckoutPrefs();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div role="group" aria-label="How you will get your order" className="flex flex-wrap gap-2">
        {ORDER_MODES.map((m) => {
          const selected = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setMode(m.id)}
              className={cn(
                "min-h-11 cursor-pointer rounded-full border px-5 text-[15px] font-bold transition-colors duration-200",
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
      {table && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
          <MapPin className="size-4" aria-hidden="true" />
          Ordering for Table {table.tableNumber}
          <button
            type="button"
            onClick={clearTable}
            className="inline-flex min-h-11 cursor-pointer items-center px-1 underline underline-offset-2 hover:no-underline"
          >
            Leave table
          </button>
        </p>
      )}
    </div>
  );
}
