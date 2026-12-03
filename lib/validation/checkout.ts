import { z } from "zod";
import { MAX_LINE_QUANTITY } from "@/lib/bag/bag";

export const FULFILLMENTS = ["delivery", "scheduled_pickup", "table", "counter"] as const;
export const MAX_ORDER_LINES = 30;

/** Trimmed text; blank becomes undefined so optional fields stay optional. */
export const optionalText = (max: number, message: string, min = 0, minMessage = message) =>
  z
    .string()
    .optional()
    .transform((v) => {
      const trimmed = v?.trim();
      return trimmed ? trimmed : undefined;
    })
    .pipe(z.string().min(min, minMessage).max(max, message).optional());

export const checkoutLineSchema = z.object({
  productId: z.uuid(),
  optionIds: z.array(z.uuid()).max(20),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY, `Order at most ${MAX_LINE_QUANTITY} of one item.`),
});

export const checkoutInputSchema = z
  .object({
    lines: z.array(checkoutLineSchema).min(1, "Your bag is empty.").max(MAX_ORDER_LINES, `Order at most ${MAX_ORDER_LINES} different items at once.`),
    fulfillment: z.enum(FULFILLMENTS, "Choose how you'll get your order."),
    pickupSlotAt: z.iso.datetime({ offset: true }).optional(),
    deliveryAddress: optionalText(200, "Keep the address to 200 characters.", 10, "Enter the full address: street, building and city."),
    contactPhone: optionalText(20, "Enter a phone number like 0917 123 4567.", 7).pipe(
      z
        .string()
        .regex(/^[0-9+\- ]+$/, "Enter a phone number like 0917 123 4567.")
        .optional(),
    ),
    notes: optionalText(200, "Keep notes to 200 characters."),
    tableToken: optionalText(64, "That table code isn't valid."),
    guestName: optionalText(40, "Use 2 to 40 characters for your name.", 2),
    expectedTotalCents: z.number().int().min(0),
    clientRequestId: z.uuid(),
  })
  .superRefine((input, ctx) => {
    if (input.fulfillment === "delivery") {
      if (!input.deliveryAddress) ctx.addIssue({ code: "custom", path: ["deliveryAddress"], message: "Enter your delivery address." });
      if (!input.contactPhone) ctx.addIssue({ code: "custom", path: ["contactPhone"], message: "Enter a phone number we can reach you on." });
    }
    if (input.fulfillment === "scheduled_pickup" && !input.pickupSlotAt) {
      ctx.addIssue({ code: "custom", path: ["pickupSlotAt"], message: "Choose a pickup time." });
    }
  });

export type CheckoutLine = z.output<typeof checkoutLineSchema>;
export type CheckoutInput = z.output<typeof checkoutInputSchema>;
export type FulfillmentChoice = (typeof FULFILLMENTS)[number];
