import type { Metadata } from "next";
import { Suspense } from "react";
import { ItemForm } from "@/components/admin/item-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "New item" };

export default function NewItemPage() {
  return (
    <PageShell title="New item" description="Something you keep in the storeroom and use in recipes.">
      <Suspense fallback={<CardSkeleton height={460} />}>
        <NewItem />
      </Suspense>
    </PageShell>
  );
}

async function NewItem() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/inventory/new");
  return <ItemForm />;
}
