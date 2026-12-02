import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Boxes, Coffee, LayoutList, QrCode, Settings, Users, Wallet } from "lucide-react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES, hasRole, type Role } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Admin" };

const AREAS: { title: string; body: string; roles: readonly Role[]; icon: typeof Coffee; arrives?: string; href?: string }[] = [
  { title: "Products", body: "Menu items, options, photos and what's sold out.", roles: MANAGEMENT_ROLES, icon: Coffee, href: "/admin/products" },
  { title: "Categories", body: "Menu sections and their order.", roles: MANAGEMENT_ROLES, icon: LayoutList, href: "/admin/categories" },
  { title: "Inventory", body: "Stock, recipes, restocks and low-stock alerts.", roles: MANAGEMENT_ROLES, icon: Boxes, arrives: "M3" },
  { title: "Staff", body: "Accounts, roles and shifts.", roles: MANAGEMENT_ROLES, icon: Users, arrives: "M7" },
  { title: "Tables & QR codes", body: "Table numbers and printable QR codes.", roles: MANAGEMENT_ROLES, icon: QrCode, arrives: "M7" },
  { title: "Store settings", body: "Hours, pickup slots and the delivery fee.", roles: MANAGEMENT_ROLES, icon: Settings, arrives: "M7" },
  { title: "Wallet top-ups", body: "Add test credit to customer wallets.", roles: ["owner"], icon: Wallet, arrives: "M7" },
];

export default function AdminPage() {
  return (
    <PageShell title="Admin" description="Run the store.">
      <Suspense fallback={<CardSkeleton height={180} />}>
        <AdminAreas />
      </Suspense>
    </PageShell>
  );
}

async function AdminAreas() {
  const user = await requireRolePage(MANAGEMENT_ROLES, "/admin");
  const areas = AREAS.filter((a) => hasRole(user.role, a.roles));
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
      {areas.map(({ title, body, icon: Icon, arrives, href }) => (
        <li key={title} className="relative flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-card transition-shadow duration-200 has-[a:hover]:shadow-float">
          <Icon className="size-6 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-extrabold">
            {href ? (
              <Link href={href} className="text-foreground no-underline after:absolute after:inset-0 after:rounded-lg hover:text-primary">
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
          <p className="text-sm text-muted-foreground">{body}</p>
          {arrives && <p className="text-xs font-bold text-muted-foreground">Being built: arrives in {arrives}.</p>}
        </li>
      ))}
    </ul>
  );
}
