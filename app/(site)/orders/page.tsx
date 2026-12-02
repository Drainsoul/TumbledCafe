import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Receipt } from "lucide-react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { requireUserPage } from "@/lib/auth/guards";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <PageShell title="Orders">
      <Suspense fallback={<CardSkeleton height={220} />}>
        <OrdersList />
      </Suspense>
    </PageShell>
  );
}

/** Orders arrive with checkout (M4). Until then every account has none. */
async function OrdersList() {
  await requireUserPage("/orders");
  return (
    <section className="flex max-w-xl flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
      <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
        <Receipt className="size-6" aria-hidden="true" />
      </span>
      <p className="text-lg font-bold">No orders yet</p>
      <p className="text-sm text-muted-foreground">Your current and past orders will show up here.</p>
      <Link href="/" className={cn(buttonVariants(), "mt-2 no-underline")}>
        Browse the menu
      </Link>
    </section>
  );
}
