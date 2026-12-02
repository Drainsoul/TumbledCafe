"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Menu" },
  { href: "/orders", label: "Orders" },
  { href: "/wallet", label: "Wallet" },
];

/** Renders the links at once with no active state; the active one streams in (usePathname needs <Suspense>). */
export function NavLinks() {
  return (
    <Suspense fallback={<NavLinksView pathname={null} />}>
      <NavLinksLive />
    </Suspense>
  );
}

function NavLinksLive() {
  return <NavLinksView pathname={usePathname()} />;
}

function NavLinksView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {LINKS.map((link) => {
        const active = pathname != null && (link.href === "/" ? pathname === "/" : pathname.startsWith(link.href));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center border-b-2 px-3 text-[15px] font-semibold no-underline transition-colors duration-200",
              active
                ? "border-primary font-extrabold text-primary"
                : "border-transparent text-foreground hover:text-primary",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
