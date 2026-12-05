import { addDays, isoDate, parseIsoDate } from "@/lib/shifts/week";
import { zonedDateTime, type CalendarDate } from "@/lib/slots";

export const MAX_RANGE_DAYS = 92;

export type ReportRange = { from: CalendarDate; to: CalendarDate; preset: "today" | "7d" | "30d" | "custom"; message?: string };

const DAY_MS = 86_400_000;
const daysBetween = (a: CalendarDate, b: CalendarDate) => Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS);

const lastDays = (today: CalendarDate, n: number, preset: ReportRange["preset"]): ReportRange => ({ from: addDays(today, -(n - 1)), to: today, preset });

/** Read the report range from the page's search params. Anything invalid falls back to the last 7 days, with a message. */
export function parseRange(params: { preset?: unknown; from?: unknown; to?: unknown }, today: CalendarDate): ReportRange {
  if (params.preset === "today") return lastDays(today, 1, "today");
  if (params.preset === "30d") return lastDays(today, 30, "30d");
  if (params.preset !== "custom") return lastDays(today, 7, "7d");
  const from = parseIsoDate(params.from);
  const to = parseIsoDate(params.to);
  if (!from || !to || daysBetween(from, to) < 0) return { ...lastDays(today, 7, "7d"), message: "Pick valid dates." };
  if (daysBetween(from, to) + 1 > MAX_RANGE_DAYS) return { ...lastDays(today, 7, "7d"), message: `Pick a range of up to ${MAX_RANGE_DAYS} days.` };
  return { from, to, preset: "custom" };
}

/** [from 00:00, to + 1 day 00:00) in store time, as instants. */
export function rangeBounds(range: ReportRange, timeZone: string): { start: Date; end: Date } {
  return { start: zonedDateTime(range.from, 0, timeZone), end: zonedDateTime(addDays(range.to, 1), 0, timeZone) };
}

/** Every day in the range as "YYYY-MM-DD", for zero-filling. */
export function daysOf(range: ReportRange): string[] {
  return Array.from({ length: daysBetween(range.from, range.to) + 1 }, (_, i) => isoDate(addDays(range.from, i)));
}
