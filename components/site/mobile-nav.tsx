"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Coffee, Receipt, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Menu", icon: Coffee },
  { href: "/orders", label: "Orders", icon: Receipt },
  { href: "/wallet", label: "Wallet", icon: Wallet },
];

/** Phone-width navigation: the header links move to a bar at the bottom of the screen. */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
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
