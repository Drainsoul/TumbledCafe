"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth/authorize";
import { CASH_ROLES, KITCHEN_ROLES, type Role } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { orderStatus } from "@/lib/db/schema";
import { publishOrderChange } from "@/lib/realtime/order-events";
import { advanceOrderStatus, cancelOrder, collectAndHandOver, markCashPaid, type OpResult, type Staff } from "@/lib/services/operations";

export type ActionResult = { ok: true } | { ok: false; message: string };

const BAD_INPUT: ActionResult = { ok: false, message: "Something went wrong. Refresh and try again." };

const orderIdSchema = z.object({ orderId: z.uuid() });
const advanceSchema = orderIdSchema.extend({ from: z.enum(orderStatus.enumValues) });
const cancelSchema = orderIdSchema.extend({ reason: z.string().max(500) });

/** Check the role, parse the input, run the service and publish what changed after it committed. */
async function run<T>(roles: readonly Role[], schema: z.ZodType<T>, input: unknown, op: (data: T, staff: Staff) => Promise<OpResult>): Promise<ActionResult> {
  const auth = await authorizeAction(roles);
  if (!auth.user) return { ok: false, message: auth.denied };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return BAD_INPUT;
  const result = await op(parsed.data, { id: auth.user.id, role: auth.user.role });
  if (!result.ok) return { ok: false, message: result.message };
  if (result.change) {
    if (result.change.restoredStock) updateTag("menu");
    await publishOrderChange(result.change);
  }
  return { ok: true };
}

/** Start, ready or hand over: one step on from the status the screen saw. */
export async function advanceOrderAction(input: unknown): Promise<ActionResult> {
  return run(KITCHEN_ROLES, advanceSchema, input, (data, staff) => advanceOrderStatus(getDb(), data, staff));
}

export async function markPaidAction(input: unknown): Promise<ActionResult> {
  return run(CASH_ROLES, orderIdSchema, input, (data, staff) => markCashPaid(getDb(), data.orderId, staff));
}

export async function collectAndHandOverAction(input: unknown): Promise<ActionResult> {
  return run(CASH_ROLES, orderIdSchema, input, (data, staff) => collectAndHandOver(getDb(), data, staff));
}

export async function staffCancelAction(input: unknown): Promise<ActionResult> {
  return run(KITCHEN_ROLES, cancelSchema, input, (data, staff) => cancelOrder(getDb(), data, { kind: "staff", staff }));
}
