import { z } from "zod";
import { parsePesoToCents } from "@/lib/money";

export const MIN_TOPUP_CENTS = 100; // ₱1
export const MAX_TOPUP_CENTS = 5_000_000; // ₱50,000

const amount = z.string().transform((value, ctx) => {
  const cents = parsePesoToCents(value);
  if (cents === null || cents < MIN_TOPUP_CENTS || cents > MAX_TOPUP_CENTS) {
    ctx.addIssue({ code: "custom", message: "Between ₱1 and ₱50,000." });
    return z.NEVER;
  }
  return cents;
});

/** An owner's top-up form. The request id comes from the rendered form, so a resubmit credits once. */
export const topUpSchema = z
  .object({
    userId: z.uuid(),
    amount,
    note: z.string().trim().min(3, "Add a short note (3 to 200 characters).").max(200, "Add a short note (3 to 200 characters)."),
    clientRequestId: z.uuid(),
  })
  .transform(({ amount: amountCents, ...rest }) => ({ ...rest, amountCents }));

export type TopUpInput = z.output<typeof topUpSchema>;
