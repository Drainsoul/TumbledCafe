import type { Metadata } from "next";
import { Suspense } from "react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { PosTerminal } from "@/components/staff/pos-terminal";
import { requireRolePage } from "@/lib/auth/guards";
import { CASH_ROLES } from "@/lib/auth/roles";
import { getMenu } from "@/lib/catalog/menu-cache";
import { getDb } from "@/lib/db";
import { listActiveTables } from "@/lib/services/store";

export const metadata: Metadata = { title: "POS" };

export default function PosPage() {
  return (
    <PageShell title="POS" description="Ring up walk-in orders. Take cash, or a customer's pay code from their Wallet page.">
      <Suspense fallback={<CardSkeleton height={520} />}>
        <Terminal />
      </Suspense>
    </PageShell>
  );
}

async function Terminal() {
  await requireRolePage(CASH_ROLES, "/staff/pos");
  const [menu, tables] = await Promise.all([getMenu(), listActiveTables(getDb())]);
  return <PosTerminal menu={menu} tables={tables.map((t) => ({ id: t.id, number: t.number }))} />;
}
