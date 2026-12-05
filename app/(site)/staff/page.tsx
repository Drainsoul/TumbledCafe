import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Bike, ChefHat, Store } from "lucide-react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { NextShifts } from "@/components/staff/next-shifts";
import { requireRolePage } from "@/lib/auth/guards";
import {
  CASH_ROLES,
  KITCHEN_ROLES,
  RIDER_ROLES,
  STAFF_ROLES,
  hasRole,
  type Role,
} from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Staff" };

const AREAS: {
  title: string;
  body: string;
  roles: readonly Role[];
  icon: typeof Store;
  href?: string;
  arrives?: string;
}[] = [
  {
    title: "Kitchen queue",
    body: "New, preparing and ready orders, live.",
    roles: KITCHEN_ROLES,
    icon: ChefHat,
    href: "/staff/kitchen",
  },
  {
    title: "POS",
    body: "Take walk-in orders and collect cash.",
    roles: CASH_ROLES,
    icon: Store,
    href: "/staff/pos",
  },
  {
    title: "Deliveries",
    body: "Claim ready delivery orders and mark them delivered.",
    roles: RIDER_ROLES,
    icon: Bike,
    href: "/staff/rider",
  },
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
    <div className="flex flex-col gap-6">
      <NextShifts userId={user.id} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
        {areas.map(({ title, body, icon: Icon, href, arrives }) => (
          <li
            key={title}
            className="relative flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-card transition-colors duration-200 has-[a:hover]:border-primary"
          >
            <Icon className="size-6 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-extrabold">
              {href ? (
                <Link
                  href={href}
                  className="no-underline after:absolute after:inset-0 after:rounded-lg after:content-['']"
                >
                  {title}
                </Link>
              ) : (
                title
              )}
            </h2>
            <p className="text-sm text-muted-foreground">{body}</p>
            {arrives && (
              <p className="text-xs font-bold text-muted-foreground">
                Being built: arrives in {arrives}.
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
