"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AuthorizationError, requireRole } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { ServiceError } from "@/lib/services/errors";
import { archiveProduct, createProduct, setProductAvailability, updateProduct } from "@/lib/services/catalog";
import { productInputSchema } from "@/lib/validation/catalog";

export type ProductField = "categoryId" | "name" | "description" | "price" | "imageKey";

export type ProductFormState = {
  message?: string;
  fieldErrors?: Partial<Record<ProductField, string>>;
  /** Problems with option groups, by group index. */
  groupErrors?: Record<number, string[]>;
  /** Problems with the recipe lines (only set when the form sent a recipe). */
  recipeErrors?: string[];
  attempt: number;
};

const TOP_FIELDS = new Set<string>(["categoryId", "name", "description", "price", "imageKey"]);

async function authorize(): Promise<string | null> {
  try {
    await requireRole(MANAGEMENT_ROLES);
    return null;
  } catch (error) {
    if (error instanceof AuthorizationError) return error.message;
    throw error;
  }
}

export async function saveProductAction(prev: ProductFormState, formData: FormData): Promise<ProductFormState> {
  const attempt = prev.attempt + 1;
  const denied = await authorize();
  if (denied) return { message: denied, attempt };

  let optionGroups: unknown;
  try {
    optionGroups = JSON.parse(String(formData.get("optionGroups") ?? "[]"));
  } catch {
    return { message: "The option groups couldn't be read. Reload the page and try again.", attempt };
  }

  let recipe: unknown;
  if (formData.has("recipe")) {
    try {
      recipe = JSON.parse(String(formData.get("recipe")));
    } catch {
      return { message: "The recipe couldn't be read. Reload the page and try again.", attempt };
    }
  }

  const imageKey = String(formData.get("imageKey") ?? "");
  const parsed = productInputSchema.safeParse({
    categoryId: formData.get("categoryId") ?? "",
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
    price: formData.get("price") ?? "",
    isAvailable: formData.get("isAvailable") === "on",
    imageKey: imageKey === "" ? null : imageKey,
    optionGroups,
    recipe,
  });

  if (!parsed.success) {
    const fieldErrors: Partial<Record<ProductField, string>> = {};
    const groupErrors: Record<number, string[]> = {};
    const recipeErrors: string[] = [];
    for (const issue of parsed.error.issues) {
      const [first, index] = issue.path;
      if (first === "optionGroups" && typeof index === "number") {
        (groupErrors[index] ??= []).push(issue.message);
      } else if (first === "optionGroups") {
        (groupErrors[-1] ??= []).push(issue.message);
      } else if (first === "recipe") {
        if (!recipeErrors.includes(issue.message)) recipeErrors.push(issue.message);
      } else if (typeof first === "string" && TOP_FIELDS.has(first)) {
        fieldErrors[first as ProductField] ??= issue.message;
      }
    }
    return { message: "Please fix the problems marked below.", fieldErrors, groupErrors, ...(recipeErrors.length > 0 ? { recipeErrors } : {}), attempt };
  }

  const id = formData.get("id");
  try {
    if (typeof id === "string" && id) {
      if (!z.uuid().safeParse(id).success) return { message: "That product no longer exists.", attempt };
      await updateProduct(getDb(), id, parsed.data);
    } else {
      await createProduct(getDb(), parsed.data);
    }
  } catch (error) {
    if (error instanceof ServiceError) return { message: error.message, attempt };
    throw error;
  }
  updateTag("menu");
  redirect("/admin/products?saved=1");
}

export async function toggleAvailabilityAction(id: string, isAvailable: boolean): Promise<{ ok: boolean; message?: string }> {
  const denied = await authorize();
  if (denied) return { ok: false, message: denied };
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "That product no longer exists." };
  try {
    await setProductAvailability(getDb(), id, isAvailable);
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message };
    throw error;
  }
  updateTag("menu");
  return { ok: true };
}

export async function archiveProductAction(id: string): Promise<{ ok: boolean; message?: string }> {
  const denied = await authorize();
  if (denied) return { ok: false, message: denied };
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "That product no longer exists." };
  await archiveProduct(getDb(), id);
  updateTag("menu");
  return { ok: true };
}
