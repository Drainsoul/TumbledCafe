"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/inventory", label: "Inventory" },
  { href: "/admin/staff", label: "Staff" },
  { href: "/admin/tables", label: "Tables" },
  { href: "/admin/shifts", label: "Shifts" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/settings", label: "Settings" },
];

/** Tabs across the admin area. Links render at once; the active tab streams in (usePathname needs <Suspense>). */
export function AdminNav() {
  return (
    <Suspense fallback={<AdminNavView pathname={null} />}>
      <AdminNavLive />
    </Suspense>
  );
}

function AdminNavLive() {
  return <AdminNavView pathname={usePathname()} />;
}

function AdminNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Admin" className="-mx-1 flex flex-wrap gap-1">
      {LINKS.map((link) => {
        const active = pathname != null && (link.exact ? pathname === link.href : pathname.startsWith(link.href));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold no-underline transition-colors duration-200",
              active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
