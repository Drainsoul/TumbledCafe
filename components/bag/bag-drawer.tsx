"use client";

import { useCallback, useEffect, useRef } from "react";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { MAX_LINE_QUANTITY } from "@/lib/bag/bag";
import { useBag } from "@/lib/bag/store";
import { formatPeso, formatPesoShort } from "@/lib/money";
import { cn } from "@/lib/utils";

export const BAG_DRAWER_ID = "bag-drawer";

/**
 * Layout A's bag: a native modal <dialog> that slides in from the right (modern-web-guidance:
 * navigation-drawer). A scroll-snap container makes it swipeable; an IntersectionObserver is the
 * source of truth for when it has fully opened or closed. Full width on phones.
 */
export function BagDrawer() {
  const bag = useBag();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const { open, setOpen } = bag;
  const setOpenRef = useRef(setOpen);
  useEffect(() => {
    setOpenRef.current = setOpen;
  });

  const slideOut = useCallback(() => {
    scrollerRef.current?.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  // Open or close when the shared state changes (bag button, "View bag" toast action).
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void (async () => {
        if (!CSS.supports("scroll-initial-target", "nearest")) {
          scroller.scrollTo({ left: 0, behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }
        scroller.scrollTo({ left: scroller.scrollWidth, behavior: "auto" });
      })();
    } else if (!open && dialog.open) {
      slideOut();
    }
  }, [open, slideOut]);

  // The sheet's visibility decides open/closed, whichever way it moved (button, swipe, Esc).
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;
    const threshold = 1 / window.innerWidth;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !dialog.open) return;
        if (entry.intersectionRatio < threshold) {
          dialog.close();
          setOpenRef.current(false);
        }
      },
      { root: dialog, threshold: [threshold, 1] },
    );
    observer.observe(sheet);

    const onCancel = (e: Event) => {
      if (e.cancelable) {
        e.preventDefault();
        slideOut();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!sheet.contains(e.target as Node)) slideOut();
    };
    const onClose = () => setOpenRef.current(false);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onClick);
    dialog.addEventListener("close", onClose);

    // Backdrop fade where scroll-driven animations aren't supported.
    const onScroll = () => dialog.style.setProperty("--drawer-backdrop", String(scroller.scrollLeft / Math.max(1, sheet.offsetWidth)));
    const fallback = !CSS.supports("animation-timeline: scroll()");
    if (fallback) scroller.addEventListener("scroll", onScroll);

    return () => {
      observer.disconnect();
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onClick);
      dialog.removeEventListener("close", onClose);
      if (fallback) scroller.removeEventListener("scroll", onScroll);
    };
  }, [slideOut]);

  return (
    <dialog ref={dialogRef} id={BAG_DRAWER_ID} className="drawer" aria-labelledby={`${BAG_DRAWER_ID}-title`}>
      <div ref={scrollerRef} className="drawer-scroller">
        <div ref={sheetRef} className="drawer-sheet flex flex-col gap-4 p-6">
          <div className="flex items-center justify-between gap-3">
            <h1 id={`${BAG_DRAWER_ID}-title`} className="font-heading text-3xl">
              Your bag
            </h1>
            <Button type="button" variant="ghost" size="icon" aria-label="Close bag" autoFocus onClick={slideOut}>
              <X aria-hidden="true" />
            </Button>
          </div>

          {bag.lines.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                <ShoppingBag className="size-7" aria-hidden="true" />
              </span>
              <p className="text-lg font-bold">Your bag is empty</p>
              <p className="max-w-[28ch] text-sm text-muted-foreground">Add a drink or a pastry from the menu to get started.</p>
            </div>
          ) : (
            <>
              <ul className="flex flex-col divide-y divide-border">
                {bag.lines.map((line) => (
                  <li key={line.key} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-[1_1_10rem]">
                      <p className="font-extrabold">{line.name}</p>
                      {line.optionSummary && <p className="text-sm text-muted-foreground">{line.optionSummary}</p>}
                      <p className="text-sm text-muted-foreground">{formatPesoShort(line.unitPriceCents)} each</p>
                    </div>
                    <div role="group" aria-label={`Quantity of ${line.name}`} className="flex items-center rounded-full border border-input">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={line.quantity === 1 ? `Remove ${line.name}` : `One less ${line.name}`}
                        onClick={() => bag.setQty(line.key, line.quantity - 1)}
                      >
                        {line.quantity === 1 ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}
                      </Button>
                      <span className="min-w-6 text-center font-extrabold" aria-live="polite">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`One more ${line.name}`}
                        disabled={line.quantity >= MAX_LINE_QUANTITY}
                        onClick={() => bag.setQty(line.key, line.quantity + 1)}
                      >
                        <Plus aria-hidden="true" />
                      </Button>
                    </div>
                    <span className="ml-auto w-20 text-right font-extrabold">{formatPeso(line.unitPriceCents * line.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex flex-col gap-3 border-t border-border pt-4">
                <div className="flex items-baseline justify-between">
                  <span className="font-bold">Subtotal</span>
                  <span className="font-heading text-2xl">{formatPeso(bag.subtotalCents)}</span>
                </div>
                <p className="text-sm text-muted-foreground">Delivery fee and final prices are worked out at checkout.</p>
                <Link
                  href="/checkout"
                  onClick={() => bag.setOpen(false)}
                  className={cn(buttonVariants({ size: "lg" }), "no-underline")}
                >
                  Checkout
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
