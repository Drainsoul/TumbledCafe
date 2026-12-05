import { z } from "zod";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { signUpSchema } from "./auth";

const fullName = z.string().trim().min(2, "Enter their name.").max(80, "Use 80 characters or fewer.");
const role = z.enum(STAFF_ROLES, { error: "Choose a role." });
const password = signUpSchema.shape.password;

const matches = (v: { password: string; confirm: string }) => v.password === v.confirm;
const mismatch = { path: ["confirm"], error: "Passwords don't match." };

export const staffCreateSchema = z
  .object({ fullName, email: signUpSchema.shape.email, role, password, confirm: z.string() })
  .refine(matches, mismatch);
export const staffUpdateSchema = z.object({ fullName, role });
export const staffPasswordSchema = z.object({ password, confirm: z.string() }).refine(matches, mismatch);

export type StaffCreateInput = { fullName: string; email: string; role: z.infer<typeof role>; password: string };
export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;
