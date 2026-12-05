"use server";

import { updateTag } from "next/cache";
import { fieldErrorsOf, type AdminFormState } from "@/lib/admin/form-state";
import { authorizeAction } from "@/lib/auth/authorize";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { updateStoreSettings } from "@/lib/services/store";
import { readSettingsForm, storeSettingsSchema } from "@/lib/validation/settings";

export async function saveSettingsAction(prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const attempt = prev.attempt + 1;
  const auth = await authorizeAction(MANAGEMENT_ROLES);
  if (!auth.user) return { message: auth.denied, attempt };
  const parsed = storeSettingsSchema.safeParse(readSettingsForm(form));
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error), attempt };
  await updateStoreSettings(getDb(), parsed.data);
  updateTag("store-settings");
  return { ok: true, attempt };
}
