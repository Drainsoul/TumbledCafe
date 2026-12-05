import type { z } from "zod";

/** What an admin form action hands back to `useActionState`. `attempt` changes on every submit. */
export type AdminFormState = { ok?: boolean; message?: string; fieldErrors?: Record<string, string>; attempt: number };

export type ActionResult = { ok: true } | { ok: false; message: string };

export const BAD_INPUT = "Something went wrong. Refresh and try again.";

/** The first message per field, keyed by the issue path ("hours.1", "email"). */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}
