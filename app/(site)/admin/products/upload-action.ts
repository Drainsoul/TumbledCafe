"use server";

import { AuthorizationError, requireRole } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { newImageKey, validateImageUpload } from "@/lib/storage/images";
import { getImageStorage } from "@/lib/storage/storage";

export type UploadTicket =
  | { ok: true; key: string; uploadUrl: string; headers: Record<string, string> }
  | { ok: false; error: string };

/** Managers ask for a short-lived upload URL; the browser then PUTs the photo straight to storage. */
export async function requestImageUpload(input: { contentType: string; size: number }): Promise<UploadTicket> {
  try {
    await requireRole(MANAGEMENT_ROLES);
  } catch (error) {
    if (error instanceof AuthorizationError) return { ok: false, error: error.message };
    throw error;
  }
  const check = validateImageUpload(input);
  if (!check.ok) return check;
  const storage = getImageStorage();
  if (!storage) return { ok: false, error: "Image uploads aren't set up yet. Add the R2 keys to .env.local." };

  const key = newImageKey(check.ext);
  const { url, headers } = await storage.createUpload(key, input.contentType, input.size);
  return { ok: true, key, uploadUrl: url, headers };
}
