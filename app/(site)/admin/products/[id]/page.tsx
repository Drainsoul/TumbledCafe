import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ProductForm } from "@/components/admin/product-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { getProductForEdit, listCategories } from "@/lib/services/catalog";
import { listItems } from "@/lib/services/inventory";

export const metadata: Metadata = { title: "Edit product" };

export default function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <PageShell title="Edit product">
      <Suspense fallback={<CardSkeleton height={640} />}>
        <EditProduct params={params} />
      </Suspense>
    </PageShell>
  );
}

async function EditProduct({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  await requireRolePage(MANAGEMENT_ROLES, `/admin/products/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [product, categories, items] = await Promise.all([getProductForEdit(db, id), listCategories(db), listItems(db)]);
  if (!product) notFound();
  return (
    <ProductForm
      product={product}
      categories={categories.map(({ id, name }) => ({ id, name }))}
      stockItems={items.map(({ id, name, unit }) => ({ id, name, unit }))}
    />
  );
}
