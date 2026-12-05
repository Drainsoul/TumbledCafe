"use client";

import { useCheckoutPrefs } from "@/lib/checkout/store";
import { ORDER_MODES } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * Architectural segmented switch for Delivery / Pickup / In-store. Choice is persisted locally
 * and pre-fills checkout. Shows active table context when a table QR was scanned.
 */
export function OrderModeSwitch({ className }: { className?: string }) {
  const { mode, setMode, table, clearTable } = useCheckoutPrefs();
  return (
    <div className={cn("flex flex-col gap-1.5 sm:items-end", className)}>
      <div
        role="group"
        aria-label="How you will get your order"
        className="grid w-full grid-cols-3 items-center gap-0.5 rounded-md border border-border bg-muted p-1 sm:inline-flex sm:w-auto"
      >
        {ORDER_MODES.map((m) => {
          const selected = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setMode(m.id)}
              className="relative inline-flex min-h-9 cursor-pointer items-center justify-center whitespace-nowrap rounded-[5px] px-3 text-[13px] font-semibold text-muted-foreground after:absolute after:-inset-y-1.5 after:inset-x-0 motion-safe:transition-[background-color,color,box-shadow] duration-150 hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-card sm:px-3.5"
            >
              {m.label}
            </button>
          );
        })}
      </div>
      {table && (
        <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-foreground">
          Table {table.tableNumber}
          <button
            type="button"
            onClick={clearTable}
            className="inline-flex min-h-9 cursor-pointer items-center px-1 text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Leave table
          </button>
        </p>
      )}
    </div>
  );
}
