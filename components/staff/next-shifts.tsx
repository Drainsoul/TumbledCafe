import { CalendarDays } from "lucide-react";
import { getDb } from "@/lib/db";
import { listNextShifts } from "@/lib/services/shifts";
import { shiftLabel } from "@/lib/shifts/week";
import { STORE } from "@/lib/store";

/** The signed-in staff member's upcoming (or current) shifts. Server component. */
export async function NextShifts({ userId }: { userId: string }) {
  const shifts = await listNextShifts(getDb(), userId, new Date());
  return (
    <section aria-labelledby="next-shifts-title" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-card">
      <h2 id="next-shifts-title" className="flex items-center gap-2 text-lg font-extrabold">
        <CalendarDays className="size-5 text-primary" aria-hidden="true" />
        Your next shifts
      </h2>
      {shifts.length === 0 ? (
        <p className="text-sm text-muted-foreground">No shifts scheduled.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-[15px]">
          {shifts.map((s) => (
            <li key={s.id} className="tabular-nums">
              {shiftLabel(s.startsAt, s.endsAt, STORE.timeZone)}
              {s.note && <span className="text-muted-foreground"> · {s.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
