import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffActiveButton } from "@/components/admin/staff-active-button";
import { StaffForm } from "@/components/admin/staff-form";
import { StaffPasswordForm } from "@/components/admin/staff-password-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { getStaffMember } from "@/lib/services/staff";
import { assignableRoles, canManage } from "@/lib/staff/rules";

export const metadata: Metadata = { title: "Manage staff" };

export default function ManageStaffPage({ params }: PageProps<"/admin/staff/[id]">) {
  return (
    <PageShell title="Manage staff">
      <Suspense fallback={<CardSkeleton height={720} />}>
        <Manage params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Manage({ params }: { params: PageProps<"/admin/staff/[id]">["params"] }) {
  const { id } = await params;
  const viewer = await requireRolePage(MANAGEMENT_ROLES, `/admin/staff/${encodeURIComponent(id)}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const staff = await getStaffMember(getDb(), id);
  // Accounts this person can't manage look the same as accounts that don't exist.
  if (!staff || !canManage(viewer, staff)) notFound();

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-1">
        <p className="text-xl font-extrabold">{staff.fullName}</p>
        <p className="break-all text-muted-foreground">
          {staff.email} · {ROLE_LABELS[staff.role]} · {staff.isActive ? "Active" : "Deactivated"}
        </p>
        <Link href="/admin/staff" className="mt-1 inline-flex min-h-11 w-fit items-center font-bold">
          Back to staff
        </Link>
      </div>
      <StaffForm mode="edit" roles={assignableRoles(viewer.role)} staff={{ id: staff.id, fullName: staff.fullName, role: staff.role }} />
      <StaffPasswordForm staffId={staff.id} name={staff.fullName} />
      <StaffActiveButton staffId={staff.id} name={staff.fullName} active={staff.isActive} />
    </div>
  );
}
