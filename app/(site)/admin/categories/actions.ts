"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireRole } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { ServiceError } from "@/lib/services/errors";
import { createCategory, deleteCategory, updateCategory } from "@/lib/services/catalog";
import { categoryInputSchema } from "@/lib/validation/catalog";

export type CategoryFormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: { name?: string; sortOrder?: string };
  attempt: number;
};

function readForm(formData: FormData) {
  return categoryInputSchema.safeParse({ name: formData.get("name") ?? "", sortOrder: formData.get("sortOrder") || 0 });
}

function fieldErrors(error: z.ZodError<z.input<typeof categoryInputSchema>>) {
  const flat = z.flattenError(error).fieldErrors;
  return { name: flat.name?.[0], sortOrder: flat.sortOrder?.[0] };
}

async function guard(attempt: number): Promise<CategoryFormState | null> {
  try {
    await requireRole(MANAGEMENT_ROLES);
    return null;
  } catch (error) {
    if (error instanceof AuthorizationError) return { message: error.message, attempt };
    throw error;
  }
}

export async function createCategoryAction(prev: CategoryFormState, formData: FormData): Promise<CategoryFormState> {
  const attempt = prev.attempt + 1;
  const denied = await guard(attempt);
  if (denied) return denied;
  const parsed = readForm(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), attempt };
  await createCategory(getDb(), parsed.data);
  updateTag("menu");
  return { ok: true, message: `Added “${parsed.data.name}”.`, attempt };
}

export async function updateCategoryAction(prev: CategoryFormState, formData: FormData): Promise<CategoryFormState> {
  const attempt = prev.attempt + 1;
  const denied = await guard(attempt);
  if (denied) return denied;
  const id = z.uuid().safeParse(formData.get("id"));
  const parsed = readForm(formData);
  if (!id.success) return { message: "That category no longer exists.", attempt };
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), attempt };
  try {
    await updateCategory(getDb(), id.data, parsed.data);
  } catch (error) {
    if (error instanceof ServiceError) return { message: error.message, attempt };
    throw error;
  }
  updateTag("menu");
  return { ok: true, message: "Saved.", attempt };
}

export async function deleteCategoryAction(id: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await requireRole(MANAGEMENT_ROLES);
  } catch (error) {
    if (error instanceof AuthorizationError) return { ok: false, message: error.message };
    throw error;
  }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "That category no longer exists." };
  try {
    await deleteCategory(getDb(), id);
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message };
    throw error;
  }
  updateTag("menu");
  return { ok: true };
}
