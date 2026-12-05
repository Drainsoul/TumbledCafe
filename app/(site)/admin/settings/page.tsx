import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsForm } from "@/components/admin/settings-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { centsToPesoInput } from "@/lib/money";
import { getStoreSettings } from "@/lib/services/store";

export const metadata: Metadata = { title: "Store settings" };

export default function SettingsPage() {
  return (
    <PageShell title="Store settings" description="Opening hours, pickup slots, the delivery fee and whether you're taking orders.">
      <Suspense fallback={<CardSkeleton height={720} />}>
        <Settings />
      </Suspense>
    </PageShell>
  );
}

async function Settings() {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/settings");
  const s = await getStoreSettings(getDb());
  return (
    <SettingsForm
      initial={{
        hours: s.hours.map((h) => (h ? { closed: false, open: h.open, close: h.close } : { closed: true, open: "07:00", close: "21:00" })),
        slotMinutes: String(s.slotMinutes),
        prepLeadMinutes: String(s.prepLeadMinutes),
        daysAhead: String(s.daysAhead),
        maxOrdersPerSlot: String(s.maxOrdersPerSlot),
        deliveryFee: centsToPesoInput(s.deliveryFeeCents),
        isAcceptingOrders: s.isAcceptingOrders,
        timezone: s.timezone,
      }}
    />
  );
}
