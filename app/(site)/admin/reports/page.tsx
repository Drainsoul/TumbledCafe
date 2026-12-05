import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleAlert } from "lucide-react";
import { SalesChart } from "@/components/admin/sales-chart";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { Button } from "@/components/ui/button";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { formatQty } from "@/lib/inventory/units";
import { formatPeso } from "@/lib/money";
import { parseRange, type ReportRange } from "@/lib/reports/range";
import { salesByDay, stockUsage, topProducts } from "@/lib/services/reports";
import { dayLabel, isoDate, parseIsoDate } from "@/lib/shifts/week";
import { zonedParts } from "@/lib/slots";
import { STORE } from "@/lib/store";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const PRESETS: { id: ReportRange["preset"]; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "custom", label: "Custom" },
];

const dayName = (day: string) => {
  const d = parseIsoDate(day);
  return d ? dayLabel(d) : day;
};

export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <PageShell title="Reports" description="Paid, uncancelled orders by the day they were placed, in store time.">
      <Suspense fallback={<CardSkeleton height={640} />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

const th = "px-4 py-2.5 text-left text-sm font-bold";
const td = "px-4 py-2 tabular-nums";

async function Reports({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/reports");
  const params = await searchParams;
  const range = parseRange(params, zonedParts(new Date(), STORE.timeZone));
  const db = getDb();
  const [days, products, stock] = await Promise.all([salesByDay(db, range), topProducts(db, range), stockUsage(db, range)]);
  const totalSales = days.reduce((s, d) => s + d.salesCents, 0);
  const totalOrders = days.reduce((s, d) => s + d.orders, 0);
  const totalFees = days.reduce((s, d) => s + d.deliveryFeeCents, 0);

  return (
    <div className="flex flex-col gap-8">
      <search>
        <form method="GET" action="/admin/reports" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-bold">Range</legend>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <label
                  key={p.id}
                  className={cn(
                    "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-bold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                    range.preset === p.id ? "border-primary bg-secondary" : "border-input bg-card hover:bg-muted",
                  )}
                >
                  <input type="radio" name="preset" value={p.id} defaultChecked={range.preset === p.id} className="accent-primary" />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-end gap-3">
            {(["from", "to"] as const).map((k) => (
              <div key={k} className="flex flex-col gap-1.5">
                <label htmlFor={`range-${k}`} className="text-sm font-bold">
                  {k === "from" ? "From" : "To"} <span className="font-semibold text-muted-foreground">(for Custom)</span>
                </label>
                <input
                  id={`range-${k}`}
                  type="date"
                  name={k}
                  defaultValue={isoDate(range[k])}
                  className="h-11 rounded-full border border-input bg-card px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              </div>
            ))}
            <Button type="submit" size="lg">
              Show report
            </Button>
          </div>
          {range.message && (
            <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-destructive">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              {range.message} Showing the last 7 days.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {dayName(isoDate(range.from))} – {dayName(isoDate(range.to))}
          </p>
        </form>
      </search>

      <section aria-labelledby="sales-title" className="flex flex-col gap-4">
        <h2 id="sales-title" className="font-heading text-3xl">
          Sales by day
        </h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            ["Sales", formatPeso(totalSales)],
            ["Orders", String(totalOrders)],
            ["Average order", totalOrders ? formatPeso(Math.round(totalSales / totalOrders)) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-border bg-card p-4 shadow-card">
              <dt className="text-sm text-muted-foreground">{k}</dt>
              <dd className="text-2xl font-extrabold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="rounded-lg border border-border bg-card p-5 shadow-card">
          <SalesChart days={days} labelOf={dayName} />
        </div>
        <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-card">
          <table className="w-full text-[15px]">
            <caption className="visually-hidden">Sales by day</caption>
            <thead className="border-b border-border bg-muted">
              <tr>
                <th scope="col" className={th}>Day</th>
                <th scope="col" className={cn(th, "text-right")}>Orders</th>
                <th scope="col" className={cn(th, "text-right")}>Sales</th>
                <th scope="col" className={cn(th, "text-right")}>Delivery fees</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className="border-b border-border">
                  <th scope="row" className="px-4 py-2 text-left font-semibold">{dayName(d.day)}</th>
                  <td className={cn(td, "text-right")}>{d.orders}</td>
                  <td className={cn(td, "text-right")}>{formatPeso(d.salesCents)}</td>
                  <td className={cn(td, "text-right")}>{formatPeso(d.deliveryFeeCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="font-extrabold">
              <tr>
                <th scope="row" className="px-4 py-2 text-left">Total</th>
                <td className={cn(td, "text-right")}>{totalOrders}</td>
                <td className={cn(td, "text-right")}>{formatPeso(totalSales)}</td>
                <td className={cn(td, "text-right")}>{formatPeso(totalFees)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section aria-labelledby="products-title" className="flex flex-col gap-4">
        <h2 id="products-title" className="font-heading text-3xl">
          Top products
        </h2>
        {products.length === 0 ? (
          <p className="text-muted-foreground">No sales in this range.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-card">
            <table className="w-full text-[15px]">
              <caption className="visually-hidden">Top products by quantity sold</caption>
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th scope="col" className={th}>#</th>
                  <th scope="col" className={th}>Product</th>
                  <th scope="col" className={cn(th, "text-right")}>Sold</th>
                  <th scope="col" className={cn(th, "text-right")}>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p, i) => (
                  <tr key={p.productId} className="border-b border-border last:border-b-0">
                    <td className={td}>{i + 1}</td>
                    <th scope="row" className="px-4 py-2 text-left font-semibold">{p.name}</th>
                    <td className={cn(td, "text-right")}>{p.quantity}</td>
                    <td className={cn(td, "text-right")}>{formatPeso(p.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="stock-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="stock-title" className="font-heading text-3xl">
            Stock usage
          </h2>
          <p className="text-sm text-muted-foreground">Used by orders (stock put back by cancellations is subtracted), wasted, and restocked.</p>
        </div>
        {stock.length === 0 ? (
          <p className="text-muted-foreground">No stock moved in this range.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-card">
            <table className="w-full text-[15px]">
              <caption className="visually-hidden">Stock usage by storeroom item</caption>
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th scope="col" className={th}>Item</th>
                  <th scope="col" className={cn(th, "text-right")}>Used</th>
                  <th scope="col" className={cn(th, "text-right")}>Wasted</th>
                  <th scope="col" className={cn(th, "text-right")}>Restocked</th>
                </tr>
              </thead>
              <tbody>
                {stock.map((s) => (
                  <tr key={s.itemId} className="border-b border-border last:border-b-0">
                    <th scope="row" className="px-4 py-2 text-left font-semibold">{s.name}</th>
                    <td className={cn(td, "text-right")}>{formatQty(s.used, s.unit)}</td>
                    <td className={cn(td, "text-right")}>{formatQty(s.wasted, s.unit)}</td>
                    <td className={cn(td, "text-right")}>{formatQty(s.restocked, s.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
