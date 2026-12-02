"use server";

import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { safeCallbackPath } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { ServiceError } from "@/lib/services/errors";
import { registerCustomer } from "@/lib/services/users";
import { loginSchema, signUpSchema } from "@/lib/validation/auth";

type Field = "fullName" | "email" | "password";

export type AuthFormState = {
  message?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  values?: { fullName?: string; email?: string };
  /** Changes on every failed submit so the form can move focus again. */
  attempt: number;
};

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

function firstErrors(error: z.ZodError): Partial<Record<Field, string>> {
  const flat = z.flattenError(error).fieldErrors as Partial<Record<Field, string[]>>;
  return Object.fromEntries(Object.entries(flat).map(([key, messages]) => [key, messages?.[0]])) as Partial<
    Record<Field, string>
  >;
}

export async function signUpAction(prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { fullName: text(formData.get("fullName")), email: text(formData.get("email")) };
  const attempt = prev.attempt + 1;
  const parsed = signUpSchema.safeParse({ ...values, password: text(formData.get("password")) });
  if (!parsed.success) {
    return { message: "Please fix the fields marked below.", fieldErrors: firstErrors(parsed.error), values, attempt };
  }

  try {
    await registerCustomer(getDb(), parsed.data);
  } catch (error) {
    if (error instanceof ServiceError && error.code === "EMAIL_TAKEN") {
      return { fieldErrors: { email: error.message }, values, attempt };
    }
    throw error;
  }

  // Throws a redirect on success, which Next.js handles.
  await signIn("credentials", { email: parsed.data.email, password: parsed.data.password, redirectTo: "/?welcome=1" });
  return { attempt };
}

export async function loginAction(prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { email: text(formData.get("email")) };
  const attempt = prev.attempt + 1;
  const parsed = loginSchema.safeParse({ ...values, password: text(formData.get("password")) });
  if (!parsed.success) {
    return { message: "Please fix the fields marked below.", fieldErrors: firstErrors(parsed.error), values, attempt };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeCallbackPath(formData.get("callbackUrl")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { message: "That email and password don't match an account. Check them and try again.", values, attempt };
    }
    throw error;
  }
  return { attempt };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
