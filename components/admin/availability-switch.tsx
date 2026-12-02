"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { toggleAvailabilityAction } from "@/app/(site)/admin/products/actions";
import { cn } from "@/lib/utils";

/** Sold-out switch for one product. Flips instantly and reverts with a message if saving fails. */
export function AvailabilitySwitch({ id, name, isAvailable }: { id: string; name: string; isAvailable: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(isAvailable);
  const [, startTransition] = useTransition();

  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
      <input
        type="checkbox"
        role="switch"
        checked={optimistic}
        aria-label={`${name} available to order`}
        onChange={(e) => {
          const next = e.target.checked;
          startTransition(async () => {
            setOptimistic(next);
            const result = await toggleAvailabilityAction(id, next);
            if (!result.ok) toast.error(result.message ?? "Couldn't change availability.");
            else toast.success(next ? `${name} is back on the menu.` : `${name} is marked sold out.`);
          });
        }}
        className="peer visually-hidden"
      />
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
          optimistic ? "bg-success" : "bg-input",
        )}
      >
        <span
          className={cn(
            "inline-block size-5 rounded-full bg-card shadow transition-transform duration-200",
            optimistic ? "translate-x-6" : "translate-x-1",
          )}
        />
      </span>
      <span className={optimistic ? "text-success" : "text-muted-foreground"}>{optimistic ? "Available" : "Sold out"}</span>
    </label>
  );
}
