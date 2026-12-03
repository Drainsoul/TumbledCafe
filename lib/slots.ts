import type { DayHours, StoreSettings } from "@/lib/db/schema";

/**
 * Store-time logic for opening hours and pickup slots. Pure and safe in the browser.
 * Every function takes `now`, and wall-clock times are read in the store's IANA zone
 * (Asia/Manila), so the server's own timezone never matters.
 */

export type SlotSettings = Pick<
  StoreSettings,
  "timezone" | "hours" | "slotMinutes" | "prepLeadMinutes" | "daysAhead" | "maxOrdersPerSlot" | "isAcceptingOrders"
>;

export type CalendarDate = { year: number; month: number; day: number };
export type ZonedParts = CalendarDate & { weekday: number; minutes: number };

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** The wall-clock date, weekday (0 = Sunday) and minutes since midnight in `timeZone`. */
export function zonedParts(now: Date, timeZone: string): ZonedParts {
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(now).map((p) => [p.type, p.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month, day, weekday, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** How far `timeZone` is ahead of UTC at `instant`, in milliseconds. */
function offsetMs(instant: number, timeZone: string): number {
  const p = zonedParts(new Date(instant), timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, 0, p.minutes);
  return wall - Math.floor(instant / 60_000) * 60_000;
}

/** The instant at which the wall clock in `timeZone` shows `minutes` past midnight on `date`. */
export function zonedDateTime(date: CalendarDate, minutes: number, timeZone: string): Date {
  const guess = Date.UTC(date.year, date.month - 1, date.day, 0, minutes);
  let instant = guess - offsetMs(guess, timeZone);
  instant = guess - offsetMs(instant, timeZone); // second pass settles DST edges
  return new Date(instant);
}

function addDays(date: CalendarDate, days: number): CalendarDate & { weekday: number } {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** "7:00 AM", "8:45 PM" */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function window(hours: DayHours): { open: number; close: number } | null {
  if (!hours) return null;
  const open = toMinutes(hours.open);
  const close = toMinutes(hours.close);
  return close > open ? { open, close } : null;
}

/** Taking orders and inside today's opening hours. */
export function isOpenNow(settings: SlotSettings, now: Date): boolean {
  if (!settings.isAcceptingOrders) return false;
  const today = zonedParts(now, settings.timezone);
  const hours = window(settings.hours[today.weekday] ?? null);
  return hours != null && today.minutes >= hours.open && today.minutes < hours.close;
}

export type PickupSlot = { at: Date; label: string; dayLabel: "Today" | "Tomorrow"; remaining: number };

/**
 * Pickup times from now through `daysAhead` store days. Each day follows its own weekday's hours.
 * A slot must start at least `prepLeadMinutes` from now and still have room under the per-slot cap.
 * `takenBySlot` maps a slot's `getTime()` to how many live orders it already has.
 */
export function pickupSlots(settings: SlotSettings, now: Date, takenBySlot: Map<number, number>): PickupSlot[] {
  if (!settings.isAcceptingOrders) return [];
  const today = zonedParts(now, settings.timezone);
  const earliest = now.getTime() + settings.prepLeadMinutes * 60_000;
  const slots: PickupSlot[] = [];
  for (let offset = 0; offset < settings.daysAhead; offset++) {
    const date = addDays(today, offset);
    const hours = window(settings.hours[date.weekday] ?? null);
    if (!hours) continue;
    for (let m = hours.open; m + settings.slotMinutes <= hours.close; m += settings.slotMinutes) {
      const at = zonedDateTime(date, m, settings.timezone);
      if (at.getTime() < earliest) continue;
      const remaining = settings.maxOrdersPerSlot - (takenBySlot.get(at.getTime()) ?? 0);
      if (remaining <= 0) continue;
      slots.push({ at, label: formatClock(m), dayLabel: offset === 0 ? "Today" : "Tomorrow", remaining });
    }
  }
  return slots;
}

/** Whether `at` is exactly one of the slots offered right now. */
export function isOfferedSlot(settings: SlotSettings, now: Date, takenBySlot: Map<number, number>, at: Date): boolean {
  return pickupSlots(settings, now, takenBySlot).some((s) => s.at.getTime() === at.getTime());
}

/** The short line in the hero: "Open today · 7:00 AM – 9:00 PM" and its closed variants. */
export function hoursLabel(settings: SlotSettings, now: Date): string {
  if (!settings.isAcceptingOrders) return "Not taking orders right now";
  const today = zonedParts(now, settings.timezone);
  const todayHours = window(settings.hours[today.weekday] ?? null);
  const tomorrowHours = window(settings.hours[addDays(today, 1).weekday] ?? null);
  const opensTomorrow = tomorrowHours ? ` · Opens tomorrow at ${formatClock(tomorrowHours.open)}` : "";
  if (!todayHours) return `Closed today${opensTomorrow}`;
  if (today.minutes < todayHours.open) return `Closed now · Opens at ${formatClock(todayHours.open)}`;
  if (today.minutes >= todayHours.close) return `Closed now${opensTomorrow}`;
  return `Open today · ${formatClock(todayHours.open)} – ${formatClock(todayHours.close)}`;
}


/** A time-independent line about the hours, for server-rendered fallbacks: "Hours 7:00 AM – 9:00 PM". */
export function usualHoursLabel(settings: Pick<SlotSettings, "hours">): string {
  const days = settings.hours.map((h) => window(h ?? null));
  const open = days.filter((d) => d != null);
  if (!open.length) return "Hours to be announced";
  const same = open.length === 7 && open.every((d) => d.open === open[0].open && d.close === open[0].close);
  return same ? `Hours ${formatClock(open[0].open)} – ${formatClock(open[0].close)}` : "Open daily · see today's hours";
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "10:15 AM, Today", "7:00 AM, Tomorrow" or "12:30 PM, Sun 6 Dec", in store time. */
export function pickupLabel(at: Date, now: Date, timeZone: string): string {
  const slot = zonedParts(at, timeZone);
  const today = zonedParts(now, timeZone);
  const tomorrow = addDays(today, 1);
  const same = (a: CalendarDate, b: CalendarDate) => a.year === b.year && a.month === b.month && a.day === b.day;
  const day = same(slot, today)
    ? "Today"
    : same(slot, tomorrow)
      ? "Tomorrow"
      : `${DAY_NAMES[slot.weekday]} ${slot.day} ${MONTH_NAMES[slot.month - 1]}`;
  return `${formatClock(slot.minutes)}, ${day}`;
}
