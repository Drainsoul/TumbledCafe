"use server";

import { z } from "zod";
import { authorizeAction } from "@/lib/auth/authorize";
import { RIDER_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { publishOrderChange } from "@/lib/realtime/order-events";
import { claimDelivery, markDelivered, pickUpDelivery, releaseDelivery } from "@/lib/services/delivery";
import type { OpResult, Staff } from "@/lib/services/operations";
import type { ActionResult } from "../actions";

const BAD_INPUT: ActionResult = { ok: false, message: "Something went wrong. Refresh and try again." };
const orderIdSchema = z.object({ orderId: z.uuid() });

/** Check the role, parse the input, run the service and publish what changed after it committed. */
async function run(input: unknown, op: (data: { orderId: string }, staff: Staff) => Promise<OpResult>): Promise<ActionResult> {
  const auth = await authorizeAction(RIDER_ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return BAD_INPUT;
  const result = await op(parsed.data, { id: auth.user.id, role: auth.user.role });
  if (!result.ok) return { ok: false, message: result.message };
  if (result.change) await publishOrderChange(result.change);
  return { ok: true };
}

export async function claimDeliveryAction(input: unknown): Promise<ActionResult> {
  return run(input, (data, staff) => claimDelivery(getDb(), data, staff));
}

export async function releaseDeliveryAction(input: unknown): Promise<ActionResult> {
  return run(input, (data, staff) => releaseDelivery(getDb(), data, staff));
}

export async function pickUpDeliveryAction(input: unknown): Promise<ActionResult> {
  return run(input, (data, staff) => pickUpDelivery(getDb(), data, staff));
}

export async function markDeliveredAction(input: unknown): Promise<ActionResult> {
  return run(input, (data, staff) => markDelivered(getDb(), data, staff));
}
