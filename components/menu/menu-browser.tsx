"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { RESET_MENU_EVENT } from "@/components/site/logo";
import type { BagLineInput } from "@/lib/bag/bag";
import { useBag } from "@/lib/bag/store";
import type { MenuCategory, MenuProduct } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";
import { FeaturedProductTile, ProductCard } from "./product-card";
import { ProductDialog } from "./product-dialog";

/** Writes ?category= / ?item= without a navigation, so the URL can be shared. */
function setQuery(key: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", url);
}

/** Cafe menu: sticky underline category bar, open signature tiles, 2-column menu rows, and product dialog. */
export function MenuBrowser({ menu }: { menu: MenuCategory[] }) {
  const params = useSearchParams();
  const bag = useBag();
  const allProducts = useMemo(() => menu.flatMap((c) => c.products), [menu]);
  const bySlug = useMemo(() => new Map(allProducts.map((p) => [p.slug, p] as const)), [allProducts]);
  const [category, setCategory] = useState<string | null>(() => {
    const slug = params.get("category");
    return menu.some((c) => c.slug === slug) ? slug : null;
  });
  // Only the slug is state, so the dialog always shows the latest menu data (for example once it sells out).
  const [openSlug, setOpenSlug] = useState<string | null>(() => params.get("item"));
  const openProduct = openSlug ? (bySlug.get(openSlug) ?? null) : null;

  useEffect(() => {
    const reset = () => {
      setCategory(null);
      setOpenSlug(null);
      const url = new URL(window.location.href);
      if (url.searchParams.has("category") || url.searchParams.has("item")) {
        url.searchParams.delete("category");
        url.searchParams.delete("item");
        window.history.replaceState(window.history.state, "", url);
      }
    };
    window.addEventListener(RESET_MENU_EVENT, reset);
    return () => window.removeEventListener(RESET_MENU_EVENT, reset);
  }, []);

  const visible = category ? menu.filter((c) => c.slug === category) : menu;
  const featured = useMemo(
    () => allProducts.filter((p) => p.isPopular && p.isAvailable && p.imageKey).slice(0, 4),
    [allProducts],
  );
  const firstIds = new Set(allProducts.slice(0, 4).map((p) => p.id));

  const open = (product: MenuProduct) => {
    setOpenSlug(product.slug);
    setQuery("item", product.slug);
  };
  const close = () => {
    setOpenSlug(null);
    setQuery("item", null);
  };
  const addToBag = (line: BagLineInput) => {
    bag.add(line);
    close();
    // After the modal has closed: a toast shown while the page is inert would be missed.
    setTimeout(() => toast.success(`Added ${line.quantity > 1 ? `${line.quantity} × ` : ""}${line.name} to your bag`, {
      action: { label: "View bag", onClick: () => bag.setOpen(true) },
    }), 50);
  };
  const quickAdd = (product: MenuProduct) => {
    if (product.optionGroups.length > 0) return open(product);
    addToBag({ productId: product.id, name: product.name, unitPriceCents: product.priceCents, optionIds: [], optionSummary: "", quantity: 1 });
  };

  return (
    <>
      <div
        role="group"
        aria-label="Show category"
        className="sticky top-[72px] z-20 -mx-4 flex snap-x snap-proximity gap-6 overflow-x-auto border-b border-border bg-background/95 px-4 backdrop-blur-xs [scrollbar-width:none] md:-mx-8 md:px-8"
      >
        {[
          { slug: null, name: "All", count: allProducts.length },
          ...menu.map((c) => ({ slug: c.slug, name: c.name, count: c.products.length })),
        ].map((c) => {
          const pressed = category === c.slug;
          return (
            <button
              key={c.slug ?? "all"}
              type="button"
              aria-pressed={pressed}
              onClick={() => {
                setCategory(c.slug);
                setQuery("category", c.slug);
              }}
              className={cn(
                "relative inline-flex min-h-11 shrink-0 snap-start cursor-pointer items-baseline gap-1.5 py-2.5 text-sm whitespace-nowrap motion-safe:transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary after:motion-safe:transition-transform after:duration-200",
                pressed
                  ? "font-bold text-foreground after:scale-x-100"
                  : "font-medium text-muted-foreground hover:text-foreground after:scale-x-0",
              )}
            >
              <span>{c.name}</span>
              <span className="text-xs text-muted-foreground/80 tabular-nums">{c.count}</span>
            </button>
          );
        })}
      </div>

      {!category && featured.length > 0 && (
        <section aria-labelledby="menu-featured" className="mt-7 flex flex-col gap-4 md:mt-9">
          <h2 id="menu-featured" className="font-heading text-xl tracking-tight text-foreground md:text-2xl">
            House signatures
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4 lg:gap-x-6">
            {featured.map((product, i) => (
              <FeaturedProductTile
                key={product.id}
                product={product}
                eager={i < 2}
                onOpen={() => open(product)}
                onQuickAdd={() => quickAdd(product)}
              />
            ))}
          </div>
        </section>
      )}

      {visible.map((section) => (
        <section key={section.id} aria-labelledby={`menu-${section.slug}`} className="mt-9 flex flex-col gap-2 md:mt-12">
          <div className="flex items-baseline justify-between border-b border-foreground/15 pb-2.5">
            <h2 id={`menu-${section.slug}`} className="font-heading text-xl tracking-tight text-foreground md:text-2xl">
              {section.name}
            </h2>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {section.products.length} {section.products.length === 1 ? "item" : "items"}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-10">
            {section.products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                eager={Boolean(category) && firstIds.has(product.id)}
                onOpen={() => open(product)}
                onQuickAdd={() => quickAdd(product)}
              />
            ))}
          </div>
        </section>
      ))}

      <ProductDialog product={openProduct} onClose={close} onAdd={addToBag} />
    </>
  );
}
