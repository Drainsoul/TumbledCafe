"use server";

import { fieldErrorsOf, type AdminFormState } from "@/lib/admin/form-state";
import { authorizeAction } from "@/lib/auth/authorize";
import { getDb } from "@/lib/db";
import { publish } from "@/lib/realtime/server";
import { channels, events } from "@/lib/realtime/channels";
import { topUpWallet } from "@/lib/services/topups";
import { topUpSchema } from "@/lib/validation/topups";

const OWNER = ["owner"] as const;

export async function topUpAction(prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const attempt = prev.attempt + 1;
  const auth = await authorizeAction(OWNER);
  if (!auth.user) return { message: auth.denied, attempt };
  const parsed = topUpSchema.safeParse(Object.fromEntries(["userId", "amount", "note", "clientRequestId"].map((n) => [n, String(form.get(n) ?? "")])));
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error), attempt };
  const result = await topUpWallet(getDb(), parsed.data, { id: auth.user.id, role: auth.user.role });
  if (!result.ok) return { message: result.message, attempt };
  // Let the account holder's bell and toast pick it up now, not at their next poll.
  if (!result.replayed) await publish(channels.user(parsed.data.userId), events.notification, {});
  return { ok: true, attempt };
}
