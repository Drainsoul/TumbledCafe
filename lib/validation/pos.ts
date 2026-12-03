import { z } from "zod";
import { MAX_ORDER_LINES, checkoutLineSchema, optionalText } from "./checkout";

export const POS_FULFILLMENTS = ["counter", "table"] as const;
export const POS_PAYMENTS = ["cash", "wallet"] as const;

/** A sale rung up at the POS. Prices are never sent: the server quotes, and checks `expectedTotalCents`. */
export const posInputSchema = z
  .object({
    lines: z.array(checkoutLineSchema).min(1, "The ticket is empty.").max(MAX_ORDER_LINES, `At most ${MAX_ORDER_LINES} different items per sale.`),
    fulfillment: z.enum(POS_FULFILLMENTS, "Choose counter or table."),
    tableId: z.uuid().optional(),
    name: optionalText(40, "Use 2 to 40 characters for the name.", 2),
    notes: optionalText(200, "Keep notes to 200 characters."),
    payment: z.enum(POS_PAYMENTS, "Choose cash or wallet."),
    payCode: z
      .string()
      .optional()
      .transform((v) => v?.replace(/\s/g, "") || undefined)
      .pipe(z.string().regex(/^[0-9]{6}$/, "Pay codes are 6 digits.").optional()),
    expectedTotalCents: z.number().int().min(0),
    clientRequestId: z.uuid(),
  })
  .superRefine((v, ctx) => {
    if (v.fulfillment === "table" && !v.tableId) ctx.addIssue({ code: "custom", path: ["tableId"], message: "Choose a table." });
    if (v.payment === "cash" && !v.name) ctx.addIssue({ code: "custom", path: ["name"], message: "Enter a name for the call-out." });
    if (v.payment === "wallet" && !v.payCode) ctx.addIssue({ code: "custom", path: ["payCode"], message: "Enter the customer's 6-digit pay code." });
  });

export type PosInput = z.infer<typeof posInputSchema>;
