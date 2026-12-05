import { z } from "zod";
import { parseIsoDate } from "@/lib/shifts/week";
import { zonedDateTime } from "@/lib/slots";
import { STORE } from "@/lib/store";

const QUARTER = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const MAX_MINUTES = 16 * 60;
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** A shift as a manager enters it: one store-time day, start and end on the quarter hour. */
export const shiftInputSchema = z
  .object({
    userId: z.uuid({ error: "Choose who's working." }),
    date: z.string().refine((v) => parseIsoDate(v) !== null, { error: "Pick a date." }),
    start: z.string().regex(QUARTER, { error: "Use times on the quarter hour." }),
    end: z.string().regex(QUARTER, { error: "Use times on the quarter hour." }),
    note: z.string().trim().max(120, { error: "Keep the note under 120 characters." }).optional(),
  })
  .superRefine((v, ctx) => {
    const length = minutes(v.end) - minutes(v.start);
    if (length <= 0) ctx.addIssue({ code: "custom", path: ["end"], message: "The shift has to end after it starts." });
    else if (length > MAX_MINUTES) ctx.addIssue({ code: "custom", path: ["end"], message: "A shift can be at most 16 hours." });
  })
  .transform((v) => {
    const date = parseIsoDate(v.date)!;
    return {
      userId: v.userId,
      startsAt: zonedDateTime(date, minutes(v.start), STORE.timeZone),
      endsAt: zonedDateTime(date, minutes(v.end), STORE.timeZone),
      note: v.note ? v.note : null,
    };
  });

export type ShiftInput = z.output<typeof shiftInputSchema>;
