import type { Metadata } from "next";
import { Suspense } from "react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listCategories } from "@/lib/services/catalog";
import { AddCategoryForm, CategoryRow } from "./category-row";

export const metadata: Metadata = { title: "Categories" };

export default function CategoriesPage() {
  return (
    <PageShell title="Categories" description="Sections of the menu, in the order customers see them.">
      <Suspense fallback={<CardSkeleton height={320} />}>
        <Categories />
      </Suspense>
    </PageShell>
  );
}

async function Categories() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/categories");
  const categories = await listCategories(getDb());
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section aria-labelledby="add-category" className="rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id="add-category" className="font-heading text-2xl">
          Add a category
        </h2>
        <AddCategoryForm nextSortOrder={categories.length} />
      </section>
      <section aria-labelledby="all-categories" className="rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id="all-categories" className="font-heading text-2xl">
          All categories
        </h2>
        {categories.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No categories yet. Add one above.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {categories.map((c) => (
              <CategoryRow key={c.id} id={c.id} name={c.name} sortOrder={c.sortOrder} productCount={c.productCount} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
