import { formatPeso } from "@/lib/money";
import type { DaySales } from "@/lib/services/reports";

/**
 * Daily sales as thin bars (one series, so no legend: the section title names it). Each bar has a
 * hover/focus tooltip; the table below the chart is the accessible equivalent. Bars use the brand
 * primary, which passes the 3:1 contrast check on the card surface (dataviz validator).
 */
export function SalesChart({ days, labelOf }: { days: DaySales[]; labelOf: (day: string) => string }) {
  const max = Math.max(...days.map((d) => d.salesCents), 0);
  const total = days.reduce((sum, d) => sum + d.salesCents, 0);
  const best = days.reduce<DaySales | null>((b, d) => (d.salesCents > (b?.salesCents ?? 0) ? d : b), null);
  const summary = best ? `Daily sales, ${formatPeso(total)} in total. Best day ${labelOf(best.day)} with ${formatPeso(best.salesCents)}.` : "Daily sales: no sales in this range.";
  const showEvery = Math.ceil(days.length / 10); // keep axis labels from colliding on long ranges

  return (
    <figure className="flex flex-col gap-2">
      <div role="img" aria-label={summary} className="relative flex h-48 items-end gap-0.5 border-b border-border px-1">
        {/* Recessive grid: one line at the top value. */}
        {max > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border">
            <span className="absolute -top-2.5 left-0 bg-card pr-1 text-xs text-muted-foreground tabular-nums">{formatPeso(max)}</span>
          </span>
        )}
        {days.map((d) => (
          <div key={d.day} aria-hidden="true" className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
            <div
              className="w-full max-w-10 rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80"
              style={{ height: max > 0 ? `${Math.max((d.salesCents / max) * 100, d.salesCents > 0 ? 2 : 0)}%` : "0%" }}
            />
            <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max rounded-md border border-border bg-card px-2 py-1 text-xs shadow-card group-hover:block">
              <span className="font-bold">{labelOf(d.day)}</span>
              <br />
              {formatPeso(d.salesCents)} · {d.orders} {d.orders === 1 ? "order" : "orders"}
            </span>
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-0.5 px-1 text-[11px] text-muted-foreground">
        {days.map((d, i) => (
          <span key={d.day} className="min-w-0 flex-1 truncate text-center">
            {i % showEvery === 0 ? labelOf(d.day).split(" ").slice(1).join(" ") : ""}
          </span>
        ))}
      </div>
      <figcaption className="visually-hidden">{summary} The table below lists every day.</figcaption>
    </figure>
  );
}
