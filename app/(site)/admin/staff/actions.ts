"use server";

import { z } from "zod";
import { BAD_INPUT, fieldErrorsOf, type ActionResult, type AdminFormState } from "@/lib/admin/form-state";
import { authorizeAction } from "@/lib/auth/authorize";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { publishOrderChange } from "@/lib/realtime/order-events";
import type { Staff } from "@/lib/services/operations";
import { createStaff, setStaffActive, setStaffPassword, updateStaff, type StaffResult } from "@/lib/services/staff";
import { staffCreateSchema, staffPasswordSchema, staffUpdateSchema } from "@/lib/validation/staff";

const fields = (form: FormData, names: string[]) => Object.fromEntries(names.map((n) => [n, String(form.get(n) ?? "")]));
const targetId = (form: FormData) => z.uuid().safeParse(form.get("targetId"));

/** Publish released deliveries after commit, and turn the service result into form state. */
async function settle(result: StaffResult, attempt: number): Promise<AdminFormState> {
  if (!result.ok) return result.field ? { message: result.message, fieldErrors: { [result.field]: result.message }, attempt } : { message: result.message, attempt };
  await Promise.all(result.changes.map(publishOrderChange));
  return { ok: true, attempt };
}

async function staffForm<T>(
  prev: AdminFormState,
  form: FormData,
  schema: z.ZodType<T>,
  names: string[],
  op: (data: T, staff: Staff) => Promise<StaffResult>,
): Promise<AdminFormState> {
  const attempt = prev.attempt + 1;
  const auth = await authorizeAction(MANAGEMENT_ROLES);
  if (!auth.user) return { message: auth.denied, attempt };
  const parsed = schema.safeParse(fields(form, names));
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error), attempt };
  return settle(await op(parsed.data, { id: auth.user.id, role: auth.user.role }), attempt);
}

export async function createStaffAction(prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  return staffForm(prev, form, staffCreateSchema, ["fullName", "email", "role", "password", "confirm"], (d, staff) => createStaff(getDb(), d, staff));
}

export async function updateStaffAction(prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = targetId(form);
  if (!id.success) return { message: BAD_INPUT, attempt: prev.attempt + 1 };
  return staffForm(prev, form, staffUpdateSchema, ["fullName", "role"], (d, staff) => updateStaff(getDb(), id.data, d, staff));
}

export async function setStaffPasswordAction(prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = targetId(form);
  if (!id.success) return { message: BAD_INPUT, attempt: prev.attempt + 1 };
  return staffForm(prev, form, staffPasswordSchema, ["password", "confirm"], (d, staff) => setStaffPassword(getDb(), id.data, d.password, staff));
}

export async function setStaffActiveAction(input: unknown): Promise<ActionResult> {
  const auth = await authorizeAction(MANAGEMENT_ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  const parsed = z.object({ targetId: z.uuid(), active: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: BAD_INPUT };
  const result = await setStaffActive(getDb(), parsed.data.targetId, parsed.data.active, { id: auth.user.id, role: auth.user.role });
  if (!result.ok) return { ok: false, message: result.message };
  await Promise.all(result.changes.map(publishOrderChange));
  return { ok: true };
}
