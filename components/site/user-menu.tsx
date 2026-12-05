import Link from "next/link";
import { Bike, ChefHat, LayoutDashboard, Store, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/guards";
import { CASH_ROLES, KITCHEN_ROLES, RIDER_ROLES, hasRole, isManagement, isStaff } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

/** Reads the session, so it must render inside <Suspense> (Cache Components). */
export async function UserMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className={cn(buttonVariants({ variant: "ghost" }), "no-underline")}>
          Log in
        </Link>
        <Link href="/signup" className={cn(buttonVariants(), "hidden no-underline sm:inline-flex")}>
          Sign up
        </Link>
      </div>
    );
  }

  const workArea = isManagement(user.role) ? { href: "/admin", label: "Admin" } : isStaff(user.role) ? { href: "/staff", label: "Staff" } : null;
  const shortcuts = [
    hasRole(user.role, KITCHEN_ROLES) && { href: "/staff/kitchen", label: "Kitchen", icon: ChefHat },
    hasRole(user.role, CASH_ROLES) && { href: "/staff/pos", label: "POS", icon: Store },
    hasRole(user.role, RIDER_ROLES) && { href: "/staff/rider", label: "Deliveries", icon: Bike },
  ].filter((s): s is { href: string; label: string; icon: typeof ChefHat } => Boolean(s));

  return (
    <div className="flex items-center gap-1">
      {shortcuts.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden no-underline lg:inline-flex")}>
          <Icon aria-hidden="true" />
          {label}
        </Link>
      ))}
      {workArea && (
        <Link
          href={workArea.href}
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "hidden no-underline sm:inline-flex")}
        >
          <LayoutDashboard aria-hidden="true" />
          {workArea.label}
        </Link>
      )}
      <Link
        href="/account"
        aria-label={`Account: ${user.fullName}`}
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "no-underline")}
      >
        <UserRound aria-hidden="true" />
      </Link>
    </div>
  );
}

/** Same footprint as the signed-out menu, so nothing shifts when it streams in. */
export function UserMenuFallback() {
  return <div className="h-11 w-24 rounded-full bg-muted" aria-hidden="true" />;
}
