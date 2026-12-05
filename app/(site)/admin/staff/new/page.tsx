import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffForm } from "@/components/admin/staff-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { assignableRoles } from "@/lib/staff/rules";

export const metadata: Metadata = { title: "Add staff" };

export default function NewStaffPage() {
  return (
    <PageShell title="Add staff" description="They can log in as soon as you create the account. Staff wallets start at ₱0.">
      <Suspense fallback={<CardSkeleton height={520} />}>
        <NewStaff />
      </Suspense>
    </PageShell>
  );
}

async function NewStaff() {
  const viewer = await requireRolePage(MANAGEMENT_ROLES, "/admin/staff/new");
  return <StaffForm mode="create" roles={assignableRoles(viewer.role)} />;
}
