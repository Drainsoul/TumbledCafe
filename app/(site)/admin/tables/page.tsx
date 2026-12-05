import type { Metadata } from "next";
import { Suspense } from "react";
import { TablesManager } from "@/components/admin/tables-manager";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listTables } from "@/lib/services/tables";

export const metadata: Metadata = { title: "Tables & QR codes" };

export default function TablesPage() {
  return (
    <PageShell title="Tables & QR codes" description="Each table has its own QR code. Guests scan it to order and pay cash at the counter.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Tables />
      </Suspense>
    </PageShell>
  );
}

async function Tables() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/tables");
  const tables = await listTables(getDb());
  return (
    <TablesManager
      tables={tables.map((t) => ({ id: t.id, number: t.number, isActive: t.isActive, tokenEnd: t.qrToken.slice(-6) }))}
    />
  );
}
