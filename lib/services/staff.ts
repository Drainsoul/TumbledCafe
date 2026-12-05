import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db, DbTx } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { STAFF_ROLES, type Role } from "@/lib/auth/roles";
import { firstName } from "@/lib/orders/status";
import { STAFF_MESSAGES, assignableRoles, canManage } from "@/lib/staff/rules";
import type { StaffCreateInput, StaffUpdateInput } from "@/lib/validation/staff";
import { releaseRiderWork } from "./delivery";
import { ServiceError } from "./errors";
import type { OrderChange, Staff } from "./operations";
import { createUser } from "./users";

export type StaffRow = { id: string; fullName: string; email: string; role: Role; isActive: boolean; createdAt: Date };
export type StaffResult = { ok: true; user: StaffRow; changes: OrderChange[] } | { ok: false; message: string; field?: "email" | "role" };

const columns = { id: users.id, fullName: users.fullName, email: users.email, role: users.role, isActive: users.isActive, createdAt: users.createdAt };
const ROLE_ORDER: Role[] = ["owner", "manager", "cashier", "barista", "rider"];

/** Everyone with a staff role, by role then name. Customers are never listed. */
export async function listStaff(db: Db, opts: { includeInactive: boolean }): Promise<StaffRow[]> {
  const where = opts.includeInactive ? inArray(users.role, [...STAFF_ROLES]) : and(inArray(users.role, [...STAFF_ROLES]), eq(users.isActive, true));
  const rows = await db.select(columns).from(users).where(where).orderBy(asc(users.fullName));
  return rows.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
}

/** One staff member by id, or null for customers and unknown ids. */
export async function getStaffMember(db: Db, id: string): Promise<StaffRow | null> {
  const [row] = await db.select(columns).from(users).where(and(eq(users.id, id), inArray(users.role, [...STAFF_ROLES])));
  return row ?? null;
}

/** A new staff account: ₱0 wallet and no ledger row (test credit is for customers). */
export async function createStaff(db: Db, input: StaffCreateInput, actor: Staff): Promise<StaffResult> {
  if (!assignableRoles(actor.role).includes(input.role)) return { ok: false, message: STAFF_MESSAGES.role, field: "role" };
  try {
    const user = await createUser(db, { ...input, createdBy: actor.id });
    const [row] = await db.select(columns).from(users).where(eq(users.id, user.id));
    return { ok: true, user: row, changes: [] };
  } catch (error) {
    if (error instanceof ServiceError && error.code === "EMAIL_TAKEN") return { ok: false, message: STAFF_MESSAGES.emailTaken, field: "email" };
    throw error;
  }
}

type Change = (target: StaffRow, tx: DbTx) => Promise<StaffResult | { ok: true; set: Partial<typeof users.$inferInsert>; changes?: OrderChange[] }>;

/**
 * Lock the target and re-check who may change them on the locked row. NO KEY UPDATE, not FOR
 * UPDATE: foreign-key checks from orders and status events take KEY SHARE on users rows, and a
 * full update lock would deadlock with a rider tapping Picked up at the same moment.
 */
async function changeStaff(db: Db, targetId: string, actor: Staff, change: Change): Promise<StaffResult> {
  return db.transaction(async (tx): Promise<StaffResult> => {
    const [target] = await tx.select(columns).from(users).where(eq(users.id, targetId)).for("no key update");
    if (!target || !(STAFF_ROLES as readonly string[]).includes(target.role)) return { ok: false, message: STAFF_MESSAGES.missing };
    if (target.id === actor.id) return { ok: false, message: STAFF_MESSAGES.self };
    if (!canManage(actor, target)) return { ok: false, message: STAFF_MESSAGES.notAllowed };
    const outcome = await change(target, tx);
    if ("user" in outcome || !outcome.ok) return outcome;
    const [row] = await tx.update(users).set(outcome.set).where(eq(users.id, target.id)).returning(columns);
    return { ok: true, user: row, changes: outcome.changes ?? [] };
  });
}

/** A rider leaving the rider job hands back what they hold first. */
async function leaveRiderJob(tx: DbTx, target: StaffRow, actor: Staff) {
  const released = await releaseRiderWork(tx, target.id, actor);
  if (!released.ok) return { ok: false as const, message: STAFF_MESSAGES.onTheWay(firstName(target.fullName) ?? target.fullName, released.count) };
  return { ok: true as const, changes: released.changes };
}

export function updateStaff(db: Db, targetId: string, input: StaffUpdateInput, actor: Staff): Promise<StaffResult> {
  return changeStaff(db, targetId, actor, async (target, tx) => {
    if (!assignableRoles(actor.role).includes(input.role)) return { ok: false, message: STAFF_MESSAGES.role, field: "role" };
    let changes: OrderChange[] = [];
    if (target.role === "rider" && input.role !== "rider") {
      const left = await leaveRiderJob(tx, target, actor);
      if (!left.ok) return left;
      changes = left.changes;
    }
    return { ok: true, set: { fullName: input.fullName.trim(), role: input.role }, changes };
  });
}

export async function setStaffPassword(db: Db, targetId: string, password: string, actor: Staff): Promise<StaffResult> {
  const passwordHash = await hashPassword(password); // slow on purpose: do it before taking the row lock
  return changeStaff(db, targetId, actor, async () => ({ ok: true, set: { passwordHash } }));
}

export function setStaffActive(db: Db, targetId: string, active: boolean, actor: Staff): Promise<StaffResult> {
  return changeStaff(db, targetId, actor, async (target, tx) => {
    if (!active && target.role === "rider") {
      const left = await leaveRiderJob(tx, target, actor);
      if (!left.ok) return left;
      return { ok: true, set: { isActive: false }, changes: left.changes };
    }
    return { ok: true, set: { isActive: active } };
  });
}
