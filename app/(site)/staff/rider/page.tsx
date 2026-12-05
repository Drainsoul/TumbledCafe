import type { Metadata } from "next";
import { Suspense } from "react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { RiderBoard } from "@/components/staff/rider-board";
import { requireRolePage } from "@/lib/auth/guards";
import { RIDER_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listRiderBoard } from "@/lib/services/riders";

export const metadata: Metadata = { title: "Deliveries" };

export default function RiderPage() {
  return (
    <PageShell title="Deliveries" description="Claim a ready order, pick it up, deliver it.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Board />
      </Suspense>
    </PageShell>
  );
}

async function Board() {
  const user = await requireRolePage(RIDER_ROLES, "/staff/rider");
  return <RiderBoard initial={await listRiderBoard(getDb(), { id: user.id, role: user.role })} />;
}
