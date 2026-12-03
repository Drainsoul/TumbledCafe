"use server";

import { authorizeAction } from "@/lib/auth/authorize";
import { ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { createPayCode } from "@/lib/services/pay-codes";

export type PayCodeResult = { ok: true; code: string; expiresAt: string } | { ok: false; message: string };

/** A fresh in-store pay code for the signed-in person's own wallet. */
export async function createPayCodeAction(): Promise<PayCodeResult> {
  const auth = await authorizeAction(ROLES);
  if (!auth.user) return { ok: false, message: auth.denied };
  const { code, expiresAt } = await createPayCode(getDb(), auth.user.id, new Date());
  return { ok: true, code, expiresAt: expiresAt.toISOString() };
}
