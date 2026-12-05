import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LayoutDashboard, LogOut } from "lucide-react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { requireUserPage } from "@/lib/auth/guards";
import { ROLE_LABELS, isManagement, isStaff } from "@/lib/auth/roles";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import { logoutAction } from "../../(auth)/actions";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <PageShell title="Account">
      <Suspense fallback={<CardSkeleton height={220} />}>
        <AccountDetails />
      </Suspense>
    </PageShell>
  );
}

async function AccountDetails() {
  const user = await requireUserPage("/account");
  const staff = isStaff(user.role);
  const workArea = isManagement(user.role)
    ? { href: "/admin", label: "Go to Admin" }
    : staff
      ? { href: "/staff", label: "Go to Staff area" }
      : null;
  return (
    <section className="flex max-w-xl flex-col gap-5 rounded-lg border border-border bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">{user.fullName}</h2>
          <p className="text-muted-foreground">{user.email}</p>
        </div>
        <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
      </div>
      {staff ? (
        <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
          Staff accounts are for store operations. Use a customer account to place personal orders.
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-secondary px-4 py-3 text-secondary-foreground">
          <div>
            <p className="text-sm font-bold">Wallet balance</p>
            <p className="font-heading text-3xl">{formatPeso(user.walletBalanceCents)}</p>
          </div>
          <Link href="/wallet" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "no-underline")}>
            View wallet
          </Link>
        </div>
      )}
      {workArea && (
        <Link href={workArea.href} className={cn(buttonVariants({ variant: "secondary" }), "self-start no-underline")}>
          <LayoutDashboard aria-hidden="true" />
          {workArea.label}
        </Link>
      )}
      <form action={logoutAction}>
        <Button type="submit" variant="outline">
          <LogOut aria-hidden="true" />
          Log out
        </Button>
      </form>
    </section>
  );
}
