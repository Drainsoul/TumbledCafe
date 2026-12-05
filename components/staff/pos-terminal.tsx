"use client";

import { useMemo, useReducer, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { ProductDialog } from "@/components/menu/product-dialog";
import { PosTicket, type PosTable } from "@/components/staff/pos-ticket";
import type { BagLineInput } from "@/lib/bag/bag";
import { formatPeso, formatPesoShort } from "@/lib/money";
import { ticketReducer, ticketTotals } from "@/lib/pos/ticket";
import type { MenuCategory, MenuProduct } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";

const CATEGORY_ACCENTS: Record<string, { border: string; dot: string }> = {
  coffee: { border: "border-l-primary", dot: "bg-primary" },
  tea: { border: "border-l-emerald-700", dot: "bg-emerald-700" },
  pastries: { border: "border-l-amber-700", dot: "bg-amber-700" },
  meals: { border: "border-l-stone-600", dot: "bg-stone-600" },
};
const FALLBACK_ACCENTS = Object.values(CATEGORY_ACCENTS);

function categoryAccent(slug: string, index: number) {
  return CATEGORY_ACCENTS[slug] ?? FALLBACK_ACCENTS[index % FALLBACK_ACCENTS.length]!;
}

/** The cashier's till: a dense menu on the left, the ticket on the right (stacked on phones). */
export function PosTerminal({ menu, tables }: { menu: MenuCategory[]; tables: PosTable[] }) {
  const [ticket, dispatch] = useReducer(ticketReducer, []);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [openProduct, setOpenProduct] = useState<MenuProduct | null>(null);

  const totalProducts = useMemo(() => menu.reduce((sum, c) => sum + c.products.length, 0), [menu]);

  const sections = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return menu
      .map((c, index) => ({
        ...c,
        accent: categoryAccent(c.slug, index),
        products: c.products.filter((p) => !needle || p.name.toLowerCase().includes(needle)),
      }))
      .filter((c) => (!category || c.slug === category) && c.products.length > 0);
  }, [menu, category, search]);

  const qtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of ticket) {
      map.set(line.productId, (map.get(line.productId) ?? 0) + line.quantity);
    }
    return map;
  }, [ticket]);

  const add = (line: BagLineInput) => {
    dispatch({ type: "add", line });
    setOpenProduct(null);
    // After the dialog has closed, so the announcement isn't lost behind an inert page.
    setTimeout(() => toast.success(`Added ${line.quantity > 1 ? `${line.quantity} × ` : ""}${line.name}`), 50);
  };
  const tap = (product: MenuProduct) => {
    if (product.optionGroups.length > 0) return setOpenProduct(product);
    add({ productId: product.id, name: product.name, unitPriceCents: product.priceCents, optionIds: [], optionSummary: "", quantity: 1 });
  };
  const totals = ticketTotals(ticket);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
      <section aria-labelledby="pos-menu-title" className="flex min-w-0 flex-col gap-4">
        <h2 id="pos-menu-title" className="visually-hidden">
          Menu
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="visually-hidden">Search the menu</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search the menu"
              enterKeyHint="search"
              className="min-h-11 w-full rounded-md border border-input bg-card pr-4 pl-10 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </label>
        </div>
        <div role="group" aria-label="Show category" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          <button
            type="button"
            aria-pressed={category === null}
            onClick={() => setCategory(null)}
            className={cn(
              "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md border px-3.5 text-sm font-bold transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              category === null ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
            )}
          >
            <span>All</span>
            <span className={cn("text-xs font-semibold tabular-nums", category === null ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {totalProducts}
            </span>
          </button>
          {menu.map((c, index) => {
            const active = category === c.slug;
            const accent = categoryAccent(c.slug, index);
            return (
              <button
                key={c.slug}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c.slug)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md border px-3.5 text-sm font-bold transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
                )}
              >
                <span className={cn("size-2 shrink-0 rounded-full", active ? "bg-primary-foreground" : accent.dot)} aria-hidden="true" />
                <span>{c.name}</span>
                <span className={cn("text-xs font-semibold tabular-nums", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                  {c.products.length}
                </span>
              </button>
            );
          })}
        </div>

        {sections.length === 0 ? (
          <p className="rounded-lg bg-muted px-4 py-8 text-center text-muted-foreground">No products match &ldquo;{search}&rdquo;.</p>
        ) : (
          <div className="flex flex-col gap-6">
            {sections.map((section) => (
              <div key={section.id} className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2 border-b border-border/70 pb-1.5">
                  <span className={cn("size-2 shrink-0 rounded-full", section.accent.dot)} aria-hidden="true" />
                  <h3 className="text-sm font-extrabold tracking-tight text-foreground">{section.name}</h3>
                  <span className="text-xs font-semibold text-muted-foreground tabular-nums">{section.products.length}</span>
                </div>
                <ul role="list" className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
                  {section.products.map((p) => {
                    const soldOut = !p.isAvailable;
                    const inTicket = qtyByProduct.get(p.id) ?? 0;
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          disabled={soldOut}
                          onClick={() => tap(p)}
                          className={cn(
                            "flex h-full min-h-24 w-full cursor-pointer flex-col justify-between gap-2 rounded-lg border border-l-[3px] bg-card p-3 text-left shadow-card transition-colors duration-200 outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60",
                            inTicket > 0 ? "border-primary/60 bg-primary/[0.03]" : "border-border",
                            section.accent.border,
                          )}
                        >
                          <span className="line-clamp-2 font-extrabold leading-snug">{p.name}</span>
                          <span className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-bold tabular-nums">{formatPesoShort(p.priceCents)}</span>
                            {soldOut ? (
                              <span className="text-xs font-semibold text-muted-foreground">Sold out</span>
                            ) : inTicket > 0 ? (
                              <span className="inline-flex min-w-6 items-center justify-center rounded-md bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground tabular-nums">
                                ×{inTicket}
                                <span className="visually-hidden"> in ticket</span>
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <PosTicket ticket={ticket} dispatch={dispatch} tables={tables} />

      {ticket.length > 0 && (
        <a
          href="#ticket"
          className="sticky bottom-20 z-30 flex min-h-12 items-center justify-between rounded-md bg-primary px-5 font-bold text-primary-foreground no-underline shadow-float md:bottom-4 lg:hidden"
        >
          <span>
            Ticket · {totals.count} {totals.count === 1 ? "item" : "items"}
          </span>
          <span className="tabular-nums">{formatPeso(totals.subtotalCents)}</span>
        </a>
      )}

      <ProductDialog product={openProduct} onClose={() => setOpenProduct(null)} onAdd={add} />
    </div>
  );
}
