"use server";

import { z } from "zod";
import { BAD_INPUT, fieldErrorsOf, type ActionResult, type AdminFormState } from "@/lib/admin/form-state";
import { authorizeAction } from "@/lib/auth/authorize";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { addShift, deleteShift } from "@/lib/services/shifts";
import { shiftInputSchema } from "@/lib/validation/shifts";

export async function addShiftAction(prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const attempt = prev.attempt + 1;
  const auth = await authorizeAction(MANAGEMENT_ROLES);
  if (!auth.user) return { message: auth.denied, attempt };
  const raw = Object.fromEntries(["userId", "date", "start", "end", "note"].map((n) => [n, String(form.get(n) ?? "")]));
  const parsed = shiftInputSchema.safeParse(raw);
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error), attempt };
  const result = await addShift(getDb(), parsed.data, { id: auth.user.id, role: auth.user.role });
  return result.ok ? { ok: true, attempt } : { message: result.message, attempt };
}

export async function deleteShiftAction(input: unknown): Promise<ActionResult> {
  const auth = await authorizeAction(MANAGEMENT_ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  const parsed = z.object({ shiftId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: BAD_INPUT };
  return deleteShift(getDb(), parsed.data.shiftId, { id: auth.user.id, role: auth.user.role });
}
