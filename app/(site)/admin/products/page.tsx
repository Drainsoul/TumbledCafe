import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CircleX, Pencil, Plus, TriangleAlert } from "lucide-react";
import { AvailabilitySwitch } from "@/components/admin/availability-switch";
import { ProductThumb } from "@/components/admin/product-thumb";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { formatPesoShort } from "@/lib/money";
import { listProductsAdmin } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <PageShell title="Products" description="Everything on the menu. Switch an item off when it runs out.">
      <Suspense fallback={<CardSkeleton height={420} />}>
        <ProductList />
      </Suspense>
    </PageShell>
  );
}

async function ProductList() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/products");
  const sections = await listProductsAdmin(getDb());
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <Link href="/admin/products/new" className={cn(buttonVariants(), "self-start no-underline")}>
        <Plus aria-hidden="true" />
        New product
      </Link>
      {sections.length === 0 && (
        <p className="rounded-lg border border-border bg-card p-6 text-muted-foreground shadow-card">
          No products yet. Add a category first, then your first product.
        </p>
      )}
      {sections.map(({ category, products }) => (
        <section
          key={category.id}
          aria-labelledby={`cat-${category.id}`}
          className="rounded-lg border border-border bg-card p-5 shadow-card"
        >
          <h2 id={`cat-${category.id}`} className="font-heading text-2xl">
            {category.name}
          </h2>
          <ul className="mt-2 divide-y divide-border">
            {products.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <ProductThumb imageKey={p.imageKey} name={p.name} />
                <div className="min-w-0 flex-[1_1_10rem]">
                  <p className="font-bold">{p.name}</p>
                  <p className="text-sm text-muted-foreground">{formatPesoShort(p.priceCents)}</p>
                  <StockNote stock={p.stock} />
                </div>
                <AvailabilitySwitch id={p.id} name={p.name} isAvailable={p.isAvailable} />
                <Link
                  href={`/admin/products/${p.id}`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "no-underline")}
                >
                  <Pencil aria-hidden="true" />
                  Edit<span className="visually-hidden"> {p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const LOW_STOCK_NOTE_MAX = 5;

/** A short stock note under the price, shown only when a recipe product is out or nearly out. */
function StockNote({ stock }: { stock: { makeable: number | null; shortItems: string[] } }) {
  const { makeable, shortItems } = stock;
  if (makeable === null) return null;
  if (makeable === 0) {
    return (
      <p className="mt-1 inline-flex items-start gap-1.5 text-sm font-bold text-destructive">
        <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>Out of stock{shortItems.length > 0 ? `: ${shortItems.join(", ")}` : ""}</span>
      </p>
    );
  }
  if (makeable <= LOW_STOCK_NOTE_MAX) {
    return (
      <p className="mt-1 inline-flex items-start gap-1.5 text-sm font-bold text-warning">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>Only {makeable} left</span>
      </p>
    );
  }
  return null;
}
