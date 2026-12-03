"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardCheck, PackagePlus, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { MovementKind } from "@/lib/inventory/display";
import { needsRestock } from "@/lib/inventory/stock";
import { formatQty } from "@/lib/inventory/units";
import type { InventoryRow } from "@/lib/services/inventory";
import { cn } from "@/lib/utils";
import { StockBadge } from "./stock-badge";
import { StockMovementDialog } from "./stock-movement-dialog";

type Filter = "all" | "restock";

const ACTIONS: { kind: MovementKind; label: string; icon: typeof PackagePlus }[] = [
  { kind: "restock", label: "Restock", icon: PackagePlus },
  { kind: "adjust", label: "Count", icon: ClipboardCheck },
  { kind: "waste", label: "Waste", icon: Trash2 },
];

/** The storeroom list: a filter, one row per item, and the restock / count / waste dialog. */
export function InventoryList({ rows }: { rows: InventoryRow[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  // Only the id is state, so the dialog always shows the latest on-hand amount after a refresh.
  const [active, setActive] = useState<{ id: string; kind: MovementKind } | null>(null);
  const activeItem = active ? (rows.find((r) => r.id === active.id) ?? null) : null;

  const needing = rows.filter((r) => needsRestock(r.status));
  const visible = filter === "all" ? rows : needing;

  // With the filter on, a movement can drop its own row, taking the dialog's opener with it. Remember
  // where the user was, and once the refreshed rows arrive, move focus on if the opener is gone.
  const chipRef = useRef<HTMLButtonElement>(null);
  const savedRef = useRef<{ id: string; nextId: string | null } | null>(null);
  useEffect(() => {
    const saved = savedRef.current;
    if (!saved) return;
    savedRef.current = null;
    const stillListed = rows.some((r) => r.id === saved.id && (filter === "all" || needsRestock(r.status)));
    if (stillListed) return; // the opener is still there
    const next = saved.nextId ? document.querySelector<HTMLElement>(`[data-item-id="${saved.nextId}"] button`) : null;
    (next ?? chipRef.current)?.focus();
  }, [rows, filter]); // rows changes only when a refresh lands, not when the dialog closes
  const rememberSaved = (id: string) => {
    const index = visible.findIndex((r) => r.id === id);
    savedRef.current = { id, nextId: visible[index + 1]?.id ?? null };
  };

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-card p-6 text-muted-foreground shadow-card">
        No items yet. Add what you keep in the storeroom, like milk, beans or cups.
      </p>
    );
  }

  return (
    <>
      <div role="group" aria-label="Show items" className="flex flex-wrap gap-2">
        {(
          [
            { value: "all", label: "All" },
            { value: "restock", label: `Needs restocking (${needing.length})` },
          ] as const
        ).map((f) => {
          const pressed = filter === f.value;
          return (
            <button
              key={f.value}
              ref={f.value === "restock" ? chipRef : undefined}
              type="button"
              aria-pressed={pressed}
              onClick={() => setFilter(f.value)}
              className={cn(
                "min-h-11 shrink-0 rounded-full border px-5 text-[15px] font-bold transition-colors duration-200",
                pressed ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-foreground hover:bg-muted",
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <section aria-label="Items" className="rounded-lg border border-border bg-card px-5 shadow-card">
        {visible.length === 0 ? (
          <p className="py-6 text-muted-foreground">Nothing needs restocking right now.</p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((item) => (
              <li key={item.id} data-item-id={item.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <div className="min-w-0 flex-[1_1_11rem]">
                  <p className="font-bold">{item.name}</p>
                  <p className="text-sm text-muted-foreground">
                    Used in {item.usedIn} {item.usedIn === 1 ? "product" : "products"}
                  </p>
                </div>
                <div className="flex flex-[1_1_15rem] flex-wrap items-center gap-x-6 gap-y-2 lg:flex-none">
                  <dl className="flex gap-x-6 text-sm">
                    <div className="lg:w-24">
                      <dt className="text-muted-foreground">On hand</dt>
                      <dd className="text-base font-extrabold tabular-nums">{formatQty(item.qtyOnHand, item.unit)}</dd>
                    </div>
                    <div className="lg:w-24">
                      <dt className="text-muted-foreground">Low at</dt>
                      <dd className="font-semibold tabular-nums">{formatQty(item.lowStockThreshold, item.unit)}</dd>
                    </div>
                  </dl>
                  <StockBadge status={item.status} className="lg:min-w-28" />
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                  {ACTIONS.map(({ kind, label, icon: Icon }) => (
                    <Button
                      key={kind}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActive({ id: item.id, kind })}
                    >
                      <Icon aria-hidden="true" />
                      {label}
                      <span className="visually-hidden"> {item.name}</span>
                    </Button>
                  ))}
                  <Link
                    href={`/admin/inventory/${item.id}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "no-underline")}
                  >
                    Details<span className="visually-hidden"> for {item.name}</span>
                    <ChevronRight aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StockMovementDialog item={activeItem} kind={active?.kind ?? "restock"} onSaved={rememberSaved} onClose={() => setActive(null)} />
    </>
  );
}
