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

/** The cashier's till: a dense menu on the left, the ticket on the right (stacked on phones). */
export function PosTerminal({ menu, tables }: { menu: MenuCategory[]; tables: PosTable[] }) {
  const [ticket, dispatch] = useReducer(ticketReducer, []);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [openProduct, setOpenProduct] = useState<MenuProduct | null>(null);

  const products = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return menu
      .filter((c) => !category || c.slug === category)
      .flatMap((c) => c.products)
      .filter((p) => !needle || p.name.toLowerCase().includes(needle));
  }, [menu, category, search]);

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
      <section aria-labelledby="pos-menu-title" className="flex min-w-0 flex-col gap-3">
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
              className="h-11 w-full rounded-full border border-input bg-card pr-4 pl-10 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </label>
        </div>
        <div role="group" aria-label="Show category" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {[{ slug: null, name: "All" }, ...menu.map((c) => ({ slug: c.slug, name: c.name }))].map((c) => (
            <button
              key={c.slug ?? "all"}
              type="button"
              aria-pressed={category === c.slug}
              onClick={() => setCategory(c.slug)}
              className={cn(
                "h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-bold transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                category === c.slug ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>

        {products.length === 0 ? (
          <p className="rounded-lg bg-muted px-4 py-8 text-center text-muted-foreground">No products match &ldquo;{search}&rdquo;.</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {products.map((p) => {
              const soldOut = !p.isAvailable;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={soldOut}
                    onClick={() => tap(p)}
                    className="flex h-full min-h-24 w-full cursor-pointer flex-col justify-between gap-2 rounded-lg border border-border bg-card p-3 text-left shadow-card transition-colors duration-200 outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="line-clamp-2 font-extrabold leading-snug">{p.name}</span>
                    <span className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-bold tabular-nums">{formatPesoShort(p.priceCents)}</span>
                      <span className="text-muted-foreground">{soldOut ? "Sold out" : p.optionGroups.length > 0 ? "Options" : ""}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PosTicket ticket={ticket} dispatch={dispatch} tables={tables} />

      {ticket.length > 0 && (
        <a
          href="#ticket"
          className="sticky bottom-20 z-30 flex h-12 items-center justify-between rounded-full bg-primary px-5 font-bold text-primary-foreground no-underline shadow-float md:bottom-4 lg:hidden"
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
