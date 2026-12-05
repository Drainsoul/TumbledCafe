import { and, asc, eq, gt, gte, lt } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { staffShifts, users } from "@/lib/db/schema";
import { STAFF_ROLES, type Role } from "@/lib/auth/roles";
import { firstName } from "@/lib/orders/status";
import { shiftLabel } from "@/lib/shifts/week";
import { canSchedule } from "@/lib/staff/rules";
import { STORE } from "@/lib/store";
import type { ShiftInput } from "@/lib/validation/shifts";
import type { Staff } from "./operations";

export type ShiftRow = { id: string; userId: string; fullName: string; role: Role; isActive: boolean; startsAt: Date; endsAt: Date; note: string | null };
export type ShiftResult = { ok: true; shift: ShiftRow } | { ok: false; message: string };

export const SHIFT_MESSAGES = {
  notAllowed: "You can't schedule this person.",
  inactive: "That account is deactivated.",
  missing: "That shift no longer exists.",
  started: "This shift has already started, so it stays on the record.",
  past: "Pick a time that hasn't started yet.",
  overlap: (name: string, label: string) => `${name} already has a shift then (${label}).`,
} as const;

const columns = {
  id: staffShifts.id,
  userId: staffShifts.userId,
  fullName: users.fullName,
  role: users.role,
  isActive: users.isActive,
  startsAt: staffShifts.startsAt,
  endsAt: staffShifts.endsAt,
  note: staffShifts.note,
};

const isStaff = (role: Role) => (STAFF_ROLES as readonly string[]).includes(role);

/**
 * Put someone on the schedule. Locks their user row (NO KEY UPDATE, as staff changes do), so two
 * managers adding overlapping shifts for the same person at once are serialized and the second
 * sees the first. Shifts that only touch (one ends as the next starts) are fine.
 */
export async function addShift(db: Db, input: ShiftInput, actor: Staff, now = new Date()): Promise<ShiftResult> {
  // Past shifts can't be removed (they're the record), so they can't be added either.
  if (input.startsAt <= now) return { ok: false, message: SHIFT_MESSAGES.past };
  return db.transaction(async (tx): Promise<ShiftResult> => {
    const [person] = await tx
      .select({ id: users.id, fullName: users.fullName, role: users.role, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, input.userId))
      .for("no key update");
    if (!person || !isStaff(person.role) || !canSchedule(actor, person)) return { ok: false, message: SHIFT_MESSAGES.notAllowed };
    if (!person.isActive) return { ok: false, message: SHIFT_MESSAGES.inactive };
    const [clash] = await tx
      .select({ startsAt: staffShifts.startsAt, endsAt: staffShifts.endsAt })
      .from(staffShifts)
      .where(and(eq(staffShifts.userId, person.id), lt(staffShifts.startsAt, input.endsAt), gt(staffShifts.endsAt, input.startsAt)))
      .limit(1);
    if (clash) {
      return { ok: false, message: SHIFT_MESSAGES.overlap(firstName(person.fullName) ?? person.fullName, shiftLabel(clash.startsAt, clash.endsAt, STORE.timeZone)) };
    }
    const [row] = await tx.insert(staffShifts).values({ ...input, createdBy: actor.id }).returning({ id: staffShifts.id });
    return {
      ok: true,
      shift: {
        id: row.id,
        userId: person.id,
        fullName: person.fullName,
        role: person.role,
        isActive: person.isActive,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        note: input.note,
      },
    };
  });
}

/** Take an upcoming shift off the schedule. Shifts that have started stay as the record. */
export async function deleteShift(db: Db, shiftId: string, actor: Staff, now = new Date()): Promise<{ ok: true } | { ok: false; message: string }> {
  return db.transaction(async (tx) => {
    const [shift] = await tx
      .select({ id: staffShifts.id, startsAt: staffShifts.startsAt, userId: staffShifts.userId })
      .from(staffShifts)
      .where(eq(staffShifts.id, shiftId))
      .for("update");
    if (!shift) return { ok: false as const, message: SHIFT_MESSAGES.missing };
    // Lock the person row FOR SHARE so a concurrent promotion can't race canSchedule.
    const [person] = await tx
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(users.id, shift.userId))
      .for("share");
    if (!person || !canSchedule(actor, person)) return { ok: false as const, message: SHIFT_MESSAGES.notAllowed };
    if (shift.startsAt <= now) return { ok: false as const, message: SHIFT_MESSAGES.started };
    await tx.delete(staffShifts).where(eq(staffShifts.id, shift.id));
    return { ok: true as const };
  });
}

/** Shifts starting in [from, to), earliest first, then by name. */
export function listShiftsBetween(db: Db, from: Date, to: Date): Promise<ShiftRow[]> {
  return db
    .select(columns)
    .from(staffShifts)
    .innerJoin(users, eq(users.id, staffShifts.userId))
    .where(and(gte(staffShifts.startsAt, from), lt(staffShifts.startsAt, to)))
    .orderBy(asc(staffShifts.startsAt), asc(users.fullName));
}

/** A person's shifts that haven't ended yet, earliest first. */
export function listNextShifts(db: Db, userId: string, now: Date, limit = 5): Promise<ShiftRow[]> {
  return db
    .select(columns)
    .from(staffShifts)
    .innerJoin(users, eq(users.id, staffShifts.userId))
    .where(and(eq(staffShifts.userId, userId), gt(staffShifts.endsAt, now)))
    .orderBy(asc(staffShifts.startsAt))
    .limit(limit);
}
