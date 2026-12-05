import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UserPlus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listStaff, type StaffRow } from "@/lib/services/staff";
import { canManage } from "@/lib/staff/rules";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage({ searchParams }: PageProps<"/admin/staff">) {
  return (
    <PageShell title="Staff" description="Staff accounts and their roles. Deactivate an account to stop it working straight away.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <StaffList searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

function Status({ active }: { active: boolean }) {
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-bold", active ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground")}>
      {active ? "Active" : "Deactivated"}
    </span>
  );
}

async function StaffList({ searchParams }: { searchParams: PageProps<"/admin/staff">["searchParams"] }) {
  const viewer = await requireRolePage(MANAGEMENT_ROLES, "/admin/staff");
  const showAll = (await searchParams).all === "1";
  const staff = await listStaff(getDb(), { includeInactive: showAll });
  const editable = (s: StaffRow) => canManage(viewer, s);
  const manage = (s: StaffRow) =>
    editable(s) ? (
      <Link href={`/admin/staff/${s.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "no-underline")}>
        Manage<span className="visually-hidden"> {s.fullName}</span>
      </Link>
    ) : (
      <span className="text-sm text-muted-foreground">{s.id === viewer.id ? "You" : "—"}</span>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/staff/new" className={cn(buttonVariants({ size: "lg" }), "no-underline")}>
          <UserPlus aria-hidden="true" />
          Add staff
        </Link>
        <Link href={showAll ? "/admin/staff" : "/admin/staff?all=1"} className="inline-flex min-h-11 items-center font-bold">
          {showAll ? "Hide deactivated" : "Show deactivated"}
        </Link>
      </div>

      {/* Phones: stacked cards. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {staff.map((s) => (
          <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold">{s.fullName}</p>
              <Status active={s.isActive} />
            </div>
            <p className="text-sm break-all text-muted-foreground">{s.email}</p>
            <p className="text-sm">{ROLE_LABELS[s.role]}</p>
            <div>{manage(s)}</div>
          </li>
        ))}
      </ul>

      {/* Wider screens: a table. */}
      <div className="hidden overflow-hidden rounded-lg border border-border bg-card shadow-card md:block">
        <table className="w-full text-left text-[15px]">
          <caption className="visually-hidden">Staff accounts</caption>
          <thead className="border-b border-border bg-muted text-sm">
            <tr>
              <th scope="col" className="px-4 py-3 font-bold">Name</th>
              <th scope="col" className="px-4 py-3 font-bold">Email</th>
              <th scope="col" className="px-4 py-3 font-bold">Role</th>
              <th scope="col" className="px-4 py-3 font-bold">Status</th>
              <th scope="col" className="px-4 py-3 font-bold"><span className="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-2 font-bold">{s.fullName}</td>
                <td className="px-4 py-2 break-all text-muted-foreground">{s.email}</td>
                <td className="px-4 py-2">{ROLE_LABELS[s.role]}</td>
                <td className="px-4 py-2"><Status active={s.isActive} /></td>
                <td className="px-4 py-2 text-right">{manage(s)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
