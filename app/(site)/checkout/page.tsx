import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckoutForm, type CheckoutSlot } from "@/components/checkout/checkout-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { getCurrentUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { isOpenNow, pickupSlots } from "@/lib/slots";
import { takenSlotCounts } from "@/lib/services/checkout";
import { getStoreSettings } from "@/lib/services/store";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <PageShell title="Checkout">
      <Suspense fallback={<CardSkeleton height={520} />}>
        <CheckoutLoader />
      </Suspense>
    </PageShell>
  );
}

/** Everything time- and person-dependent is read per request: who's ordering, open now, free slots. */
async function CheckoutLoader() {
  await connection();
  const db = getDb();
  const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings(db)]);
  const now = new Date();
  const horizon = new Date(now.getTime() + (settings.daysAhead + 1) * 24 * 60 * 60 * 1000);
  const slots: CheckoutSlot[] = pickupSlots(settings, now, await takenSlotCounts(db, now, horizon)).map((s) => ({
    at: s.at.toISOString(),
    label: s.label,
    dayLabel: s.dayLabel,
    remaining: s.remaining,
  }));
  return (
    <CheckoutForm
      account={user ? { name: user.fullName, walletBalanceCents: user.walletBalanceCents } : null}
      openNow={isOpenNow(settings, now)}
      acceptingOrders={settings.isAcceptingOrders}
      slots={slots}
    />
  );
}
