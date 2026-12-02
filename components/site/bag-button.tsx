"use client";

import { ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BAG_DRAWER_ID } from "@/components/bag/bag-drawer";
import { useBag } from "@/lib/bag/store";

/** Header bag button with the item count; opens the bag drawer. */
export function BagButton() {
  const { count, open, setOpen } = useBag();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={count ? `Bag, ${count} ${count === 1 ? "item" : "items"}` : "Bag, empty"}
      aria-expanded={open}
      aria-controls={BAG_DRAWER_ID}
      onClick={() => setOpen(true)}
      className="relative"
    >
      <ShoppingBag aria-hidden="true" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-accent px-1 text-[11px] font-extrabold text-primary-foreground"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Button>
  );
}
