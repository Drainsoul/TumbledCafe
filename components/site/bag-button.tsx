"use client";

import { ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/**
 * Layout A's bag: a drawer from the right on desktop, a full-height sheet on phones.
 * Cart contents arrive with checkout (M4); until then it shows the empty state.
 */
export function BagButton() {
  const count = 0;
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={count ? `Bag, ${count} items` : "Bag, empty"} className="relative" />
        }
      >
        <ShoppingBag aria-hidden="true" />
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 p-6 shadow-drawer sm:max-w-[420px]">
        <SheetHeader className="p-0">
          <SheetTitle className="font-heading text-3xl font-normal">Your bag</SheetTitle>
          <SheetDescription>Items you add from the menu show up here.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <ShoppingBag className="size-7" aria-hidden="true" />
          </span>
          <p className="text-lg font-bold">Your bag is empty</p>
          <p className="max-w-[28ch] text-sm text-muted-foreground">
            Add a drink or a pastry from the menu to get started.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
