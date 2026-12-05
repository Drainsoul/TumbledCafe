import Link from "next/link";
import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/guards";
import { CUSTOMER_NAV, homeHrefForRole, navItemsForRole } from "@/lib/auth/nav";
import { ROLE_LABELS, isStaff } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { BagButton } from "./bag-button";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { NotificationBell } from "./notification-bell";
import { UserMenuFallback } from "./user-menu";

/** Role-aware header: customers/guests see Menu, Orders, Wallet & Bag; staff see only their role's tools. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 print:hidden border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="mx-auto flex min-h-[72px] max-w-[1280px] items-center gap-2 px-4 md:gap-4 md:px-8">
        <Suspense fallback={<HeaderFallback />}>
          <RoleHeaderContent />
        </Suspense>
      </div>
    </header>
  );
}

function HeaderFallback() {
  return (
    <>
      <Logo href="/" />
      <NavLinks links={CUSTOMER_NAV} />
      <div className="flex-1" />
      <NotificationBell />
      <BagButton />
      <UserMenuFallback />
    </>
  );
}

async function RoleHeaderContent() {
  const user = await getCurrentUser();
  const staff = isStaff(user?.role);
  const links = navItemsForRole(user?.role);
  const homeHref = homeHrefForRole(user?.role);

  return (
    <>
      <Logo href={homeHref} />
      <NavLinks links={links} />
      <div className="flex-1" />
      <NotificationBell />
      {!staff && <BagButton />}
      {!user ? (
        <div className="flex items-center gap-2">
          <Link href="/login" className={cn(buttonVariants({ variant: "ghost" }), "no-underline")}>
            Log in
          </Link>
          <Link href="/signup" className={cn(buttonVariants(), "hidden no-underline sm:inline-flex")}>
            Sign up
          </Link>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {staff && (
            <span className="hidden rounded-sm bg-secondary px-2 py-1 text-xs font-semibold text-secondary-foreground sm:inline-block">
              {ROLE_LABELS[user.role]}
            </span>
          )}
          <Link
            href="/account"
            aria-label={`Account: ${user.fullName}`}
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "no-underline")}
          >
            <UserRound aria-hidden="true" />
          </Link>
        </div>
      )}
    </>
  );
}
