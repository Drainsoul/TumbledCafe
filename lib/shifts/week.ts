import { formatClock, zonedParts, type CalendarDate } from "@/lib/slots";

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const toUtc = (d: CalendarDate) => Date.UTC(d.year, d.month - 1, d.day);
const fromUtc = (ms: number): CalendarDate => {
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};

/** Calendar arithmetic on plain dates (no time zone involved). */
export const addDays = (d: CalendarDate, n: number): CalendarDate => fromUtc(toUtc(d) + n * DAY_MS);

export const isoDate = (d: CalendarDate) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

export function parseIsoDate(value: unknown): CalendarDate | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const d = { year, month, day };
  return isoDate(fromUtc(toUtc(d))) === value ? d : null;
}

/** The Monday on or before `date`. */
export function weekStart(date: CalendarDate): CalendarDate {
  const weekday = new Date(toUtc(date)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
}

export const weekDays = (monday: CalendarDate): CalendarDate[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** "YYYY-MM-DD" → the Monday of that week; anything else → this week's Monday. */
export function parseWeek(param: unknown, today: CalendarDate): CalendarDate {
  return weekStart(parseIsoDate(param) ?? today);
}

/** "Sat 6 Dec": a store-time day for headings and labels. */
export function dayLabel(d: CalendarDate): string {
  return `${WEEKDAYS[new Date(toUtc(d)).getUTCDay()]} ${d.day} ${MONTHS[d.month - 1]}`;
}

/** "Sat 6 Dec · 7:00 AM – 3:00 PM", in store time. */
export function shiftLabel(startsAt: Date, endsAt: Date, timeZone: string): string {
  const start = zonedParts(startsAt, timeZone);
  const end = zonedParts(endsAt, timeZone);
  return `${dayLabel(start)} · ${formatClock(start.minutes)} – ${formatClock(end.minutes)}`;
}
