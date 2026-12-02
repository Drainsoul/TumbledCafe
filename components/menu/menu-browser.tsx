"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { BagLineInput } from "@/lib/bag/bag";
import { useBag } from "@/lib/bag/store";
import type { MenuCategory, MenuProduct } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";
import { ProductCard } from "./product-card";
import { ProductDialog } from "./product-dialog";

/** Writes ?category= / ?item= without a navigation, so the URL can be shared. */
function setQuery(key: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", url);
}

/** Layout A menu: category chips, a grid per category, and the product dialog. */
export function MenuBrowser({ menu }: { menu: MenuCategory[] }) {
  const params = useSearchParams();
  const bag = useBag();
  const bySlug = useMemo(() => new Map(menu.flatMap((c) => c.products.map((p) => [p.slug, p] as const))), [menu]);
  const [category, setCategory] = useState<string | null>(() => {
    const slug = params.get("category");
    return menu.some((c) => c.slug === slug) ? slug : null;
  });
  // Only the slug is state, so the dialog always shows the latest menu data (for example once it sells out).
  const [openSlug, setOpenSlug] = useState<string | null>(() => params.get("item"));
  const openProduct = openSlug ? (bySlug.get(openSlug) ?? null) : null;

  const visible = category ? menu.filter((c) => c.slug === category) : menu;
  const firstIds = new Set(menu.flatMap((c) => c.products).slice(0, 2).map((p) => p.id));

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
      <div role="group" aria-label="Show category" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {[{ slug: null, name: "All" }, ...menu.map((c) => ({ slug: c.slug, name: c.name }))].map((c) => {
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
                "min-h-11 shrink-0 rounded-full border px-5 text-[15px] font-bold transition-colors duration-200",
                pressed ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-foreground hover:bg-muted",
              )}
            >
              {c.name}
            </button>
          );
        })}
      </div>

      {visible.map((section) => (
        <section key={section.id} aria-labelledby={`menu-${section.slug}`} className="mt-6 flex flex-col gap-4 md:mt-8">
          <h2 id={`menu-${section.slug}`} className="font-heading text-[26px] md:text-[32px]">
            {section.name}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-4">
            {section.products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                eager={firstIds.has(product.id)}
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
