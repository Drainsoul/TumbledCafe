"use client";

import { useMemo, useReducer, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { ProductDialog } from "@/components/menu/product-dialog";
import { ProductPhoto } from "@/components/menu/product-photo";
import { PosTicket, type PosTable } from "@/components/staff/pos-ticket";
import type { BagLineInput } from "@/lib/bag/bag";
import { formatPeso, formatPesoShort } from "@/lib/money";
import { ticketReducer, ticketTotals } from "@/lib/pos/ticket";
import type { MenuCategory, MenuProduct } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";

/** The cashier's till: a photo-led register menu on the left, unified receipt ticket on the right. */
export function PosTerminal({ menu, tables }: { menu: MenuCategory[]; tables: PosTable[] }) {
  const [ticket, dispatch] = useReducer(ticketReducer, []);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [openProduct, setOpenProduct] = useState<MenuProduct | null>(null);

  const sections = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return menu
      .map((c) => ({
        ...c,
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
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(350px,410px)]">
      <section aria-labelledby="pos-menu-title" className="flex min-w-0 flex-col gap-6">
        <h2 id="pos-menu-title" className="visually-hidden">
          Menu
        </h2>

        <div className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-end sm:justify-between">
          <div role="group" aria-label="Show category" className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {[{ slug: null, name: "All" }, ...menu.map((c) => ({ slug: c.slug, name: c.name }))].map((c) => {
              const active = category === c.slug;
              return (
                <button
                  key={c.slug ?? "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(c.slug)}
                  className={cn(
                    "relative min-h-11 shrink-0 cursor-pointer border-b-2 px-3.5 text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
          <label className="relative mb-2 sm:w-56">
            <span className="visually-hidden">Search the menu</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search menu…"
              enterKeyHint="search"
              className="min-h-10 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </label>
        </div>

        {sections.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No items match &ldquo;{search}&rdquo;.</p>
        ) : (
          <div className="flex flex-col gap-8">
            {sections.map((section) => (
              <div key={section.id} className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between border-b border-border/60 pb-1.5">
                  <h3 className="font-heading text-xl text-foreground">{section.name}</h3>
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">{section.products.length} items</span>
                </div>
                <ul role="list" className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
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
                            "group flex h-full min-h-[76px] w-full cursor-pointer items-center gap-3 rounded-lg border bg-card p-2 text-left transition-all duration-150 outline-none hover:border-foreground/25 hover:bg-muted/30 active:scale-[0.99] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
                            inTicket > 0 ? "border-primary bg-primary/[0.04]" : "border-border/80",
                          )}
                        >
                          <ProductPhoto
                            imageKey={p.imageKey}
                            name=""
                            sizes="56px"
                            className="aspect-square size-14 shrink-0 rounded-md"
                            imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="flex min-w-0 flex-1 flex-col justify-between gap-1 self-stretch py-0.5">
                            <span className="line-clamp-2 text-sm font-bold leading-snug text-foreground">{p.name}</span>
                            <span className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-muted-foreground tabular-nums">{formatPesoShort(p.priceCents)}</span>
                              {soldOut ? (
                                <span className="font-semibold text-muted-foreground">Sold out</span>
                              ) : inTicket > 0 ? (
                                <span className="inline-flex min-w-6 items-center justify-center rounded-sm bg-primary px-1.5 py-0.5 text-[11px] font-bold text-primary-foreground tabular-nums">
                                  ×{inTicket}
                                  <span className="visually-hidden"> in ticket</span>
                                </span>
                              ) : null}
                            </span>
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
            Order · {totals.count} {totals.count === 1 ? "item" : "items"}
          </span>
          <span className="tabular-nums">{formatPeso(totals.subtotalCents)}</span>
        </a>
      )}

      <ProductDialog product={openProduct} onClose={() => setOpenProduct(null)} onAdd={add} />
    </div>
  );
}
