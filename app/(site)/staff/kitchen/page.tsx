import type { Metadata } from "next";
import { Suspense } from "react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { KitchenBoard } from "@/components/staff/kitchen-board";
import { requireRolePage } from "@/lib/auth/guards";
import { CASH_ROLES, KITCHEN_ROLES, hasRole } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listKitchenOrders } from "@/lib/services/queue";
import { getStoreSettings } from "@/lib/services/store";

export const metadata: Metadata = { title: "Kitchen" };

export default function KitchenPage() {
  return (
    <PageShell title="Kitchen" description="New, preparing and ready orders. Tap to move each one on.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Board />
      </Suspense>
    </PageShell>
  );
}

async function Board() {
  const user = await requireRolePage(KITCHEN_ROLES, "/staff/kitchen");
  const db = getDb();
  const orders = await listKitchenOrders(db, await getStoreSettings(db));
  return <KitchenBoard initial={{ now: new Date().toISOString(), orders, viewer: { canHandOver: hasRole(user.role, CASH_ROLES) } }} />;
}
