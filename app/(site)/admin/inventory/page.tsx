import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, TriangleAlert } from "lucide-react";
import { InventoryList } from "@/components/admin/inventory-list";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { restockSummary } from "@/lib/inventory/display";
import { formatQty } from "@/lib/inventory/units";
import { listItems } from "@/lib/services/inventory";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  return (
    <PageShell title="Inventory" description="What's in the storeroom. Restock, count or record waste as it happens.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Inventory />
      </Suspense>
    </PageShell>
  );
}

async function Inventory() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/inventory");
  const rows = await listItems(getDb());
  const { count, shown } = restockSummary(rows);
  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <Link href="/admin/inventory/new" className={cn(buttonVariants(), "self-start no-underline")}>
        <Plus aria-hidden="true" />
        New item
      </Link>
      {count > 0 && (
        <section
          aria-labelledby="restock-banner-title"
          className="flex flex-col gap-2 rounded-lg border border-warning/30 bg-warning-soft p-4 text-warning"
        >
          <h2 id="restock-banner-title" className="flex items-center gap-2 font-extrabold">
            <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
            {count === 1 ? "1 item needs restocking" : `${count} items need restocking`}
          </h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 pl-7 text-sm font-semibold">
            {shown.map((r) => (
              <li key={r.id}>
                {r.name}: {formatQty(r.qtyOnHand, r.unit)}
              </li>
            ))}
            {count > shown.length && <li>and {count - shown.length} more</li>}
          </ul>
        </section>
      )}
      <InventoryList rows={rows} />
    </div>
  );
}
