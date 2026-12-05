import { z } from "zod";
import type { DayHours } from "@/lib/db/schema";
import { parsePesoToCents } from "@/lib/money";

export const SLOT_LENGTHS = [10, 15, 20, 30, 60] as const;
export const MAX_DELIVERY_FEE_CENTS = 100_000; // ₱1,000

export type SettingsField = "hours" | "slotMinutes" | "prepLeadMinutes" | "daysAhead" | "maxOrdersPerSlot" | "deliveryFee";

export type StoreSettingsInput = {
  hours: DayHours[];
  slotMinutes: number;
  prepLeadMinutes: number;
  daysAhead: number;
  maxOrdersPerSlot: number;
  deliveryFeeCents: number;
  isAcceptingOrders: boolean;
};

const QUARTER = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** One weekday as the form sends it. A closed day ignores its times. */
const dayInput = z
  .object({ closed: z.boolean(), open: z.string(), close: z.string() })
  .transform((day, ctx): DayHours => {
    if (day.closed) return null;
    if (!QUARTER.test(day.open) || !QUARTER.test(day.close)) {
      ctx.addIssue({ code: "custom", message: "Use times on the quarter hour." });
      return z.NEVER;
    }
    if (minutes(day.close) <= minutes(day.open)) {
      ctx.addIssue({ code: "custom", message: "Closing time must be after opening time." });
      return z.NEVER;
    }
    return { open: day.open, close: day.close };
  });

const wholeNumber = (min: number, max: number, message: string) =>
  z.coerce.number({ error: message }).int({ error: message }).min(min, { error: message }).max(max, { error: message });

const deliveryFee = z.string().transform((value, ctx) => {
  const cents = parsePesoToCents(value);
  if (cents === null || cents > MAX_DELIVERY_FEE_CENTS) {
    ctx.addIssue({ code: "custom", message: "Up to ₱1,000." });
    return z.NEVER;
  }
  return cents;
});

/** Store settings as a manager edits them. Hours are stored Sunday-first (index 0 = Sunday). */
export const storeSettingsSchema = z
  .object({
    hours: z.array(dayInput).length(7),
    slotMinutes: z.coerce
      .number()
      .refine((n) => (SLOT_LENGTHS as readonly number[]).includes(n), { error: "Choose 10, 15, 20, 30 or 60 minutes." }),
    prepLeadMinutes: wholeNumber(0, 240, "Between 0 and 240 minutes."),
    daysAhead: wholeNumber(1, 7, "Between 1 and 7 days."),
    maxOrdersPerSlot: wholeNumber(1, 100, "Between 1 and 100 orders."),
    deliveryFee,
    isAcceptingOrders: z.boolean(),
  })
  .transform(({ deliveryFee: deliveryFeeCents, ...rest }): StoreSettingsInput => ({ ...rest, deliveryFeeCents }));

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

/** Read the settings form (hours.<0-6>.closed|open|close and the other fields) into plain values for the schema. */
export function readSettingsForm(form: FormData): unknown {
  return {
    hours: Array.from({ length: 7 }, (_, d) => ({
      closed: form.get(`hours.${d}.closed`) === "on",
      open: text(form, `hours.${d}.open`),
      close: text(form, `hours.${d}.close`),
    })),
    slotMinutes: text(form, "slotMinutes"),
    prepLeadMinutes: text(form, "prepLeadMinutes"),
    daysAhead: text(form, "daysAhead"),
    maxOrdersPerSlot: text(form, "maxOrdersPerSlot"),
    deliveryFee: text(form, "deliveryFee"),
    isAcceptingOrders: form.get("isAcceptingOrders") === "on",
  };
}
