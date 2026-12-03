"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AuthorizationError, requireRole } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { ServiceError } from "@/lib/services/errors";
import { archiveItem, createItem, recordMovement, updateItem } from "@/lib/services/inventory";
import { itemInputSchema, itemUpdateSchema, movementInputSchema } from "@/lib/validation/inventory";

export type ItemField = "name" | "unit" | "lowStockThreshold" | "openingQty";

export type ItemFormState = {
  ok?: true;
  message?: string;
  fieldErrors?: Partial<Record<ItemField, string>>;
  attempt: number;
};

export type MovementResult =
  | { ok: true; qtyAfter: number }
  | { ok: false; message: string; field?: "amount" | "note" };

const ITEM_FIELDS = new Set<string>(["name", "unit", "lowStockThreshold", "openingQty"]);
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

async function authorize(): Promise<{ user: { id: string }; denied?: undefined } | { user?: undefined; denied: string }> {
  try {
    return { user: await requireRole(MANAGEMENT_ROLES) };
  } catch (error) {
    if (error instanceof AuthorizationError) return { denied: error.message };
    throw error;
  }
}

function itemFieldErrors(issues: z.core.$ZodIssue[]) {
  const fieldErrors: Partial<Record<ItemField, string>> = {};
  for (const issue of issues) {
    const [first] = issue.path;
    if (typeof first === "string" && ITEM_FIELDS.has(first)) fieldErrors[first as ItemField] ??= issue.message;
  }
  return fieldErrors;
}

export async function createItemAction(prev: ItemFormState, formData: FormData): Promise<ItemFormState> {
  const attempt = prev.attempt + 1;
  const auth = await authorize();
  if (!auth.user) return { message: auth.denied, attempt };

  const parsed = itemInputSchema.safeParse({
    name: text(formData, "name"),
    unit: text(formData, "unit"),
    lowStockThreshold: text(formData, "lowStockThreshold"),
    openingQty: text(formData, "openingQty"),
  });
  if (!parsed.success) {
    return { message: "Please fix the problems marked below.", fieldErrors: itemFieldErrors(parsed.error.issues), attempt };
  }

  try {
    await createItem(getDb(), parsed.data, auth.user.id);
  } catch (error) {
    if (error instanceof ServiceError) {
      return error.code === "CONFLICT"
        ? { message: error.message, fieldErrors: { name: error.message }, attempt }
        : { message: error.message, attempt };
    }
    throw error;
  }
  updateTag("menu");
  redirect("/admin/inventory?saved=1");
}

export async function updateItemAction(prev: ItemFormState, formData: FormData): Promise<ItemFormState> {
  const attempt = prev.attempt + 1;
  const auth = await authorize();
  if (!auth.user) return { message: auth.denied, attempt };

  const id = text(formData, "id");
  if (!z.uuid().safeParse(id).success) return { message: "That item no longer exists.", attempt };

  const parsed = itemUpdateSchema.safeParse({
    name: text(formData, "name"),
    lowStockThreshold: text(formData, "lowStockThreshold"),
  });
  if (!parsed.success) {
    return { message: "Please fix the problems marked below.", fieldErrors: itemFieldErrors(parsed.error.issues), attempt };
  }

  try {
    await updateItem(getDb(), id, parsed.data);
  } catch (error) {
    if (error instanceof ServiceError) {
      return error.code === "CONFLICT"
        ? { message: error.message, fieldErrors: { name: error.message }, attempt }
        : { message: error.message, attempt };
    }
    throw error;
  }
  updateTag("menu");
  return { ok: true, message: "Saved.", attempt };
}

export async function recordMovementAction(
  itemId: string,
  input: { kind: string; amount: string; note: string },
): Promise<MovementResult> {
  const auth = await authorize();
  if (!auth.user) return { ok: false, message: auth.denied };
  if (!z.uuid().safeParse(itemId).success) return { ok: false, message: "That item no longer exists." };

  const parsed = movementInputSchema.safeParse({
    kind: String(input?.kind ?? ""),
    amount: String(input?.amount ?? ""),
    note: String(input?.note ?? ""),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path[0];
    return { ok: false, message: issue.message, ...(field === "amount" || field === "note" ? { field } : {}) };
  }

  try {
    const { qtyAfter } = await recordMovement(getDb(), itemId, parsed.data, auth.user.id);
    updateTag("menu");
    return { ok: true, qtyAfter };
  } catch (error) {
    if (error instanceof ServiceError) {
      return { ok: false, message: error.message, ...(error.code === "CONFLICT" ? { field: "amount" as const } : {}) };
    }
    throw error;
  }
}

export async function archiveItemAction(id: string): Promise<{ ok: boolean; message?: string }> {
  const auth = await authorize();
  if (!auth.user) return { ok: false, message: auth.denied };
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "That item no longer exists." };
  try {
    await archiveItem(getDb(), id);
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message };
    throw error;
  }
  updateTag("menu");
  return { ok: true };
}
