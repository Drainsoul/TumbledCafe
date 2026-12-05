import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DeleteShiftButton } from "@/components/admin/delete-shift-button";
import { ShiftForm } from "@/components/admin/shift-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listShiftsBetween } from "@/lib/services/shifts";
import { listStaff } from "@/lib/services/staff";
import { addDays, dayLabel, isoDate, parseWeek, weekDays } from "@/lib/shifts/week";
import { formatClock, zonedDateTime, zonedParts } from "@/lib/slots";
import { canSchedule } from "@/lib/staff/rules";
import { STORE } from "@/lib/store";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shifts" };

export default function ShiftsPage({ searchParams }: PageProps<"/admin/shifts">) {
  return (
    <PageShell title="Shifts" description="Who's working when. Shifts are a schedule only: they don't change what anyone can do in the app.">
      <Suspense fallback={<CardSkeleton height={560} />}>
        <Week searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Week({ searchParams }: { searchParams: PageProps<"/admin/shifts">["searchParams"] }) {
  const viewer = await requireRolePage(MANAGEMENT_ROLES, "/admin/shifts");
  const now = new Date();
  const today = zonedParts(now, STORE.timeZone);
  const monday = parseWeek((await searchParams).week, today);
  const days = weekDays(monday);
  const db = getDb();
  const [shifts, staff] = await Promise.all([
    listShiftsBetween(db, zonedDateTime(monday, 0, STORE.timeZone), zonedDateTime(addDays(monday, 7), 0, STORE.timeZone)),
    listStaff(db, { includeInactive: false }),
  ]);
  const schedulable = staff.filter((s) => canSchedule(viewer, s)).map((s) => ({ id: s.id, label: `${s.fullName} · ${ROLE_LABELS[s.role]}` }));
  const byDay = new Map<string, typeof shifts>();
  for (const s of shifts) {
    const key = isoDate(zonedParts(s.startsAt, STORE.timeZone));
    byDay.set(key, [...(byDay.get(key) ?? []), s]);
  }
  const todayKey = isoDate(today);
  const defaultDate = days.some((d) => isoDate(d) === todayKey) ? todayKey : isoDate(days[0]);
  const weekLink = (d: typeof monday) => `/admin/shifts?week=${isoDate(d)}`;
  const navLink = cn(buttonVariants({ variant: "outline", size: "sm" }), "no-underline");

  return (
    <div className="flex flex-col gap-6">
      <ShiftForm key={defaultDate} staff={schedulable} defaultDate={defaultDate} />

      <nav aria-label="Weeks" className="flex flex-wrap items-center gap-2">
        <Link href={weekLink(addDays(monday, -7))} className={navLink}>
          <ChevronLeft aria-hidden="true" />
          Previous week
        </Link>
        <Link href="/admin/shifts" className={navLink}>
          This week
        </Link>
        <Link href={weekLink(addDays(monday, 7))} className={navLink}>
          Next week
          <ChevronRight aria-hidden="true" />
        </Link>
        <p className="ml-auto text-sm font-bold">
          {dayLabel(days[0])} – {dayLabel(days[6])}
        </p>
      </nav>

      <div className="grid gap-3 lg:grid-cols-7">
        {days.map((d) => {
          const key = isoDate(d);
          const list = byDay.get(key) ?? [];
          return (
            <section key={key} aria-labelledby={`day-${key}`} className={cn("flex flex-col gap-2 rounded-lg bg-muted p-3", key === todayKey && "ring-2 ring-primary")}>
              <h2 id={`day-${key}`} className="text-sm font-extrabold">
                {dayLabel(d)}
                {key === todayKey && <span className="font-semibold text-muted-foreground"> · today</span>}
              </h2>
              {list.length === 0 ? (
                <p className="text-sm text-muted-foreground">No shifts.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {list.map((s) => (
                    <li key={s.id} className="flex flex-col gap-1 rounded-md border border-border bg-card p-3 text-sm shadow-card">
                      <p className="font-bold">{s.fullName}</p>
                      <p className="text-muted-foreground">
                        {ROLE_LABELS[s.role]}
                        {!s.isActive && <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-bold">Deactivated</span>}
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatClock(zonedParts(s.startsAt, STORE.timeZone).minutes)} – {formatClock(zonedParts(s.endsAt, STORE.timeZone).minutes)}
                      </p>
                      {s.note && <p className="text-muted-foreground">{s.note}</p>}
                      {s.startsAt > now && canSchedule(viewer, { id: s.userId, role: s.role }) && (
                        <DeleteShiftButton shiftId={s.id} label={`${s.fullName}, ${dayLabel(d)}`} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
