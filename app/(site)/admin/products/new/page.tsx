import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductForm } from "@/components/admin/product-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listCategories } from "@/lib/services/catalog";
import { listItems } from "@/lib/services/inventory";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage() {
  return (
    <PageShell title="New product">
      <Suspense fallback={<CardSkeleton height={640} />}>
        <NewProduct />
      </Suspense>
    </PageShell>
  );
}

async function NewProduct() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/products/new");
  const db = getDb();
  const [categories, items] = await Promise.all([listCategories(db), listItems(db)]);
  return (
    <ProductForm
      categories={categories.map(({ id, name }) => ({ id, name }))}
      stockItems={items.map(({ id, name, unit }) => ({ id, name, unit }))}
    />
  );
}
