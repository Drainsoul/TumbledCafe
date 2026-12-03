import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ItemForm } from "@/components/admin/item-form";
import { StockBadge } from "@/components/admin/stock-badge";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import type { StockUnit } from "@/lib/db/schema";
import { REASON_LABELS, formatDelta } from "@/lib/inventory/display";
import { stockStatus } from "@/lib/inventory/stock";
import { formatQty } from "@/lib/inventory/units";
import { getItem, listMovements, listRecipeUses, type MovementRow } from "@/lib/services/inventory";

export const metadata: Metadata = { title: "Inventory item" };

const HISTORY_LIMIT = 50;
const when = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

export default function ItemPage({ params }: PageProps<"/admin/inventory/[id]">) {
  return (
    <PageShell title="Inventory item">
      <Suspense fallback={<CardSkeleton height={640} />}>
        <Item params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Item({ params }: { params: PageProps<"/admin/inventory/[id]">["params"] }) {
  const { id } = await params;
  await requireRolePage(MANAGEMENT_ROLES, `/admin/inventory/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const item = await getItem(db, id);
  if (!item) notFound();
  const [movements, uses] = await Promise.all([listMovements(db, id, HISTORY_LIMIT), listRecipeUses(db, id)]);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="item-summary" className="flex flex-col gap-3">
        <h2 id="item-summary" className="font-heading text-3xl">
          {item.name}
        </h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <p>
            <span className="text-muted-foreground">On hand </span>
            <span className="text-lg font-extrabold tabular-nums">{formatQty(item.qtyOnHand, item.unit)}</span>
          </p>
          <StockBadge status={stockStatus(item.qtyOnHand, item.lowStockThreshold)} />
        </div>
        <p className="text-sm text-muted-foreground">
          {uses.length === 0 ? (
            "Not used in any recipe."
          ) : (
            <>
              Used in{" "}
              {uses.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && ", "}
                  <Link href={`/admin/products/${p.id}`} className="inline-flex min-h-11 items-center font-semibold">
                    {p.name}
                  </Link>
                </span>
              ))}
              .
            </>
          )}
        </p>
      </section>

      <ItemForm item={{ id: item.id, name: item.name, unit: item.unit, lowStockThreshold: item.lowStockThreshold }} />

      <History movements={movements} unit={item.unit} />
    </div>
  );
}

/** Stacked cards on narrow containers (modern-web-guidance: responsive-table), a plain table otherwise. */
const CELL =
  "px-3 py-2.5 align-top @max-xl:flex @max-xl:justify-between @max-xl:gap-4 @max-xl:px-4 @max-xl:py-1.5 @max-xl:text-right @max-xl:before:text-left @max-xl:before:font-semibold @max-xl:before:text-muted-foreground @max-xl:before:content-[attr(data-label)]";

function History({ movements, unit }: { movements: MovementRow[]; unit: StockUnit }) {
  return (
    <section aria-labelledby="item-history" className="flex flex-col gap-3">
      <h2 id="item-history" className="font-heading text-2xl">
        History
      </h2>
      {movements.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground shadow-card">No stock changes yet.</p>
      ) : (
        <div className="@container rounded-lg border border-border bg-card shadow-card">
          <table className="w-full border-collapse text-sm @max-xl:block">
            <caption className="visually-hidden">Stock changes for this item, newest first</caption>
            <thead className="border-b border-border text-left text-muted-foreground @max-xl:hidden">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-semibold">When</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Change</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Reason</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">After</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">By</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border @max-xl:block">
              {movements.map((m) => (
                <tr key={m.id} className="@max-xl:block @max-xl:py-2">
                  <th scope="row" className="px-3 py-2.5 text-left font-semibold whitespace-nowrap @max-xl:block @max-xl:px-4 @max-xl:font-bold">
                    <time dateTime={m.createdAt.toISOString()}>{when.format(m.createdAt)}</time>
                  </th>
                  <td data-label="Change" className={`${CELL} text-right font-bold whitespace-nowrap tabular-nums`}>
                    {formatDelta(m.delta, unit)}
                  </td>
                  <td data-label="Reason" className={CELL}>
                    {REASON_LABELS[m.reason]}
                  </td>
                  <td data-label="After" className={`${CELL} text-right whitespace-nowrap tabular-nums`}>
                    {formatQty(m.qtyAfter, unit)}
                  </td>
                  <td data-label="By" className={CELL}>
                    {m.byName ?? <span className="text-muted-foreground">System</span>}
                  </td>
                  <td data-label="Note" className={`${CELL} break-words`}>
                    {m.note ?? (
                      <>
                        <span className="text-muted-foreground" aria-hidden="true">—</span>
                        <span className="visually-hidden">No note</span>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {movements.length === HISTORY_LIMIT && (
        <p className="text-sm text-muted-foreground">Showing the latest {HISTORY_LIMIT} changes.</p>
      )}
    </section>
  );
}
