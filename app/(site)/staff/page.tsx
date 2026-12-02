import type { Metadata } from "next";
import { Suspense } from "react";
import { Bike, ChefHat, Store } from "lucide-react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { STAFF_ROLES, hasRole, type Role } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Staff" };

const AREAS: { title: string; body: string; roles: readonly Role[]; icon: typeof Store; arrives: string }[] = [
  { title: "Kitchen queue", body: "New, preparing and ready orders, live.", roles: ["barista", "cashier", "manager", "owner"], icon: ChefHat, arrives: "M5" },
  { title: "POS", body: "Take walk-in orders and collect cash.", roles: ["cashier", "manager", "owner"], icon: Store, arrives: "M5" },
  { title: "Deliveries", body: "Claim ready delivery orders and mark them delivered.", roles: ["rider", "manager", "owner"], icon: Bike, arrives: "M6" },
];

export default function StaffPage() {
  return (
    <PageShell title="Staff" description="Your work areas.">
      <Suspense fallback={<CardSkeleton height={180} />}>
        <StaffAreas />
      </Suspense>
    </PageShell>
  );
}

async function StaffAreas() {
  const user = await requireRolePage(STAFF_ROLES, "/staff");
  const areas = AREAS.filter((a) => hasRole(user.role, a.roles));
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
      {areas.map(({ title, body, icon: Icon, arrives }) => (
        <li key={title} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-card">
          <Icon className="size-6 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-extrabold">{title}</h2>
          <p className="text-sm text-muted-foreground">{body}</p>
          <p className="text-xs font-bold text-muted-foreground">Being built: arrives in {arrives}.</p>
        </li>
      ))}
    </ul>
  );
}
