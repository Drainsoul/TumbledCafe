import { z } from "zod";

/** Same rule as the sign-up form's `pattern`: 8–72 characters with at least one letter and one number. */
export const PASSWORD_PATTERN = "(?=.*[A-Za-z])(?=.*\\d).{8,72}";
export const PASSWORD_RULES = "At least 8 characters, with at least one letter and one number.";

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter an email address in the format you@example.com."))
  .transform((v) => v.toLowerCase());

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name.").max(80, "Use 80 characters or fewer."),
  email,
  password: z
    .string()
    .min(8, PASSWORD_RULES)
    .max(72, "Use 72 characters or fewer.")
    .regex(/[A-Za-z]/, PASSWORD_RULES)
    .regex(/\d/, PASSWORD_RULES),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(72),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
