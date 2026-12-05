"use server";

import { z } from "zod";
import { BAD_INPUT, type ActionResult } from "@/lib/admin/form-state";
import { authorizeAction } from "@/lib/auth/authorize";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { addTable, rotateTableToken, setTableActive } from "@/lib/services/tables";

const MISSING = "That table no longer exists.";

async function run<T>(schema: z.ZodType<T> | null, input: unknown, op: (data: T) => Promise<unknown>): Promise<ActionResult> {
  const auth = await authorizeAction(MANAGEMENT_ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  let data = undefined as T;
  if (schema) {
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, message: BAD_INPUT };
    data = parsed.data;
  }
  return (await op(data)) ? { ok: true } : { ok: false, message: MISSING };
}

export async function addTableAction(): Promise<ActionResult> {
  return run(null, undefined, () => addTable(getDb()));
}

export async function setTableActiveAction(input: unknown): Promise<ActionResult> {
  return run(z.object({ id: z.uuid(), active: z.boolean() }), input, (d) => setTableActive(getDb(), d.id, d.active));
}

export async function rotateTableTokenAction(input: unknown): Promise<ActionResult> {
  return run(z.object({ id: z.uuid() }), input, (d) => rotateTableToken(getDb(), d.id));
}
