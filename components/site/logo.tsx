"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export const RESET_MENU_EVENT = "tumbled:reset-menu";

export function scrollToTopOfMenu() {
  window.dispatchEvent(new CustomEvent(RESET_MENU_EVENT));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, left: 0, behavior: reduced ? "auto" : "smooth" });
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (href !== "/" || window.location.pathname !== "/") return;
        e.preventDefault();
        scrollToTopOfMenu();
      }}
      className={cn(
        "inline-flex min-h-11 items-center font-heading text-2xl leading-none text-foreground no-underline md:text-[26px]",
        className,
      )}
    >
      Tumbled Cafe
    </Link>
  );
}
