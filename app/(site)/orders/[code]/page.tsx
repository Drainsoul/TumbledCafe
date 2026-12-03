import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClearBagOnPlaced } from "@/components/orders/clear-bag-on-placed";
import { OrderDetail } from "@/components/orders/order-detail";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireUserPage } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { getOrderForCustomer } from "@/lib/services/orders";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage({ params }: PageProps<"/orders/[code]">) {
  return (
    <PageShell title="Your order">
      <ClearBagOnPlaced />
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Order params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Order({ params }: { params: PageProps<"/orders/[code]">["params"] }) {
  const { code } = await params;
  const user = await requireUserPage(`/orders/${encodeURIComponent(code)}`);
  if (!/^TC-[A-Z0-9]{4}$/.test(code)) notFound();
  const order = await getOrderForCustomer(getDb(), code, user.id);
  if (!order) notFound();
  return <OrderDetail order={order} now={new Date()} />;
}
