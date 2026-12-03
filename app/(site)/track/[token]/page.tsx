import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClearBagOnPlaced } from "@/components/orders/clear-bag-on-placed";
import { OrderDetail } from "@/components/orders/order-detail";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { getDb } from "@/lib/db";
import { getOrderByGuestToken } from "@/lib/services/orders";

export const metadata: Metadata = { title: "Track your order", robots: { index: false, follow: false } };

/** A guest's private tracking link. Anyone with the link can see this order, so the token is long and random. */
export default function TrackPage({ params }: PageProps<"/track/[token]">) {
  return (
    <PageShell title="Your order" description="Keep this page open, or bookmark it to check back.">
      <ClearBagOnPlaced />
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Track params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Track({ params }: { params: PageProps<"/track/[token]">["params"] }) {
  await connection();
  const { token } = await params;
  const order = await getOrderByGuestToken(getDb(), token);
  if (!order) notFound();
  return <OrderDetail order={order} guest now={new Date()} />;
}
