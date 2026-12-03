import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import type { StockStatus } from "@/lib/inventory/stock";
import { cn } from "@/lib/utils";

const STATUS = {
  ok: { label: "In stock", icon: CircleCheck, className: "bg-success-soft text-success" },
  low: { label: "Low", icon: TriangleAlert, className: "bg-warning-soft text-warning" },
  out: { label: "Out", icon: CircleX, className: "bg-destructive-soft text-destructive" },
} as const;

/** Stock status as an icon plus a word, so it never depends on colour alone. */
export function StockBadge({ status, className }: { status: StockStatus; className?: string }) {
  const { label, icon: Icon, className: tone } = STATUS[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      {label}
    </span>
  );
}
