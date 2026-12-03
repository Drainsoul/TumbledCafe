"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth/authorize";
import { ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { publishOrderChange } from "@/lib/realtime/order-events";
import { cancelOrder, type Canceller, type CancelResult } from "@/lib/services/operations";

export type CancelActionResult = { ok: true; refundedCents?: number } | { ok: false; message: string };

const BAD_INPUT: CancelActionResult = { ok: false, message: "Something went wrong. Refresh and try again." };
const reason = z.string().max(500).optional();
const mineSchema = z.object({ code: z.string().min(1).max(20), reason });
const guestSchema = z.object({ token: z.string().min(1).max(100), reason });

async function finish(result: CancelResult): Promise<CancelActionResult> {
  if (!result.ok) return { ok: false, message: result.message };
  if (result.change) {
    if (result.change.restoredStock) updateTag("menu");
    await publishOrderChange(result.change);
  }
  return result.refundedCents ? { ok: true, refundedCents: result.refundedCents } : { ok: true };
}

/** A signed-in customer cancels their own order while it's still placed. */
export async function cancelMyOrderAction(input: unknown): Promise<CancelActionResult> {
  const auth = await authorizeAction(ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  const parsed = mineSchema.safeParse(input);
  if (!parsed.success) return BAD_INPUT;
  const by: Canceller = { kind: "customer", userId: auth.user.id };
  return finish(await cancelOrder(getDb(), { code: parsed.data.code, reason: parsed.data.reason }, by));
}

/** A guest cancels with the private token from their tracking link. No session needed: the token is the proof. */
export async function cancelGuestOrderAction(input: unknown): Promise<CancelActionResult> {
  const parsed = guestSchema.safeParse(input);
  if (!parsed.success) return BAD_INPUT;
  return finish(await cancelOrder(getDb(), { reason: parsed.data.reason }, { kind: "guest", token: parsed.data.token }));
}
