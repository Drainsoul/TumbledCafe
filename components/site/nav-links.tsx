"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { CUSTOMER_NAV, type NavItem } from "@/lib/auth/nav";
import { cn } from "@/lib/utils";
import { scrollToTopOfMenu } from "./logo";

/** Renders the links at once with no active state; the active one streams in (usePathname needs <Suspense>). */
export function NavLinks({ links = CUSTOMER_NAV }: { links?: readonly NavItem[] }) {
  return (
    <Suspense fallback={<NavLinksView pathname={null} links={links} />}>
      <NavLinksLive links={links} />
    </Suspense>
  );
}

function NavLinksLive({ links }: { links: readonly NavItem[] }) {
  return <NavLinksView pathname={usePathname()} links={links} />;
}

function NavLinksView({ pathname, links }: { pathname: string | null; links: readonly NavItem[] }) {
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {links.map((link) => {
        const exactOnly = link.href === "/" || link.href === "/staff";
        const active = pathname != null && (exactOnly ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            onClick={(e) => {
              if (link.href === "/" && window.location.pathname === "/") {
                e.preventDefault();
                scrollToTopOfMenu();
              }
            }}
            className={cn(
              "relative inline-flex min-h-11 items-center px-3 text-[15px] font-semibold no-underline motion-safe:transition-colors duration-200 after:absolute after:inset-x-3 after:bottom-2 after:h-0.5 after:origin-left after:rounded-full after:bg-primary after:motion-safe:transition-transform after:duration-200",
              active
                ? "font-extrabold text-primary after:scale-x-100"
                : "text-foreground hover:text-primary after:scale-x-0 hover:after:scale-x-100",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
