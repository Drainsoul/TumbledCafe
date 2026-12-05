"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Bike, CalendarDays, ChefHat, Coffee, LayoutDashboard, Receipt, Store, Wallet } from "lucide-react";
import { CUSTOMER_NAV, type NavIconKey, type NavItem } from "@/lib/auth/nav";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIconKey, typeof Coffee> = {
  menu: Coffee,
  orders: Receipt,
  wallet: Wallet,
  pos: Store,
  kitchen: ChefHat,
  rider: Bike,
  staff: CalendarDays,
  admin: LayoutDashboard,
};

/** Phone-width navigation: shows role-appropriate links at the bottom of the screen. */
export function MobileNavBar({ links = CUSTOMER_NAV }: { links?: readonly NavItem[] }) {
  return (
    <Suspense fallback={<MobileNavView pathname={null} links={links} />}>
      <MobileNavLive links={links} />
    </Suspense>
  );
}

function MobileNavLive({ links }: { links: readonly NavItem[] }) {
  return <MobileNavView pathname={usePathname()} links={links} />;
}

function MobileNavView({ pathname, links }: { pathname: string | null; links: readonly NavItem[] }) {
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-40 flex print:hidden border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {links.map(({ href, label, icon }) => {
        const Icon = ICONS[icon];
        const exactOnly = href === "/" || href === "/staff";
        const active = pathname != null && (exactOnly ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs no-underline",
              active ? "font-extrabold text-primary" : "font-semibold text-muted-foreground",
            )}
          >
            <Icon className="size-[22px]" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
