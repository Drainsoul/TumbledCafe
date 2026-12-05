"use client";

import { useId, useState } from "react";
import { CircleAlert } from "lucide-react";
import type { CheckoutSlot } from "./checkout-form";

type DayKey = "Today" | "Tomorrow";
type PeriodKey = "Morning" | "Afternoon" | "Evening";

function slotPeriod(label: string): PeriodKey {
  const isPm = label.includes("PM");
  const hour = Number.parseInt(label.split(":")[0] ?? "0", 10);
  if (!isPm) return "Morning";
  if (hour === 12 || hour < 5) return "Afternoon";
  return "Evening";
}

/** Pickup time selector: Today/Tomorrow switch + time-of-day filter so only a compact grid is shown. */
export function SlotPicker({
  slots,
  value,
  onChange,
  error,
  errorId,
}: {
  slots: CheckoutSlot[];
  value: string | null;
  onChange: (at: string) => void;
  error?: string;
  errorId: string;
}) {
  const name = useId();
  const todaySlots = slots.filter((s) => s.dayLabel === "Today");
  const tomorrowSlots = slots.filter((s) => s.dayLabel === "Tomorrow");

  const selectedSlot = value ? slots.find((s) => s.at === value) : undefined;
  const [day, setDay] = useState<DayKey>(() => {
    if (selectedSlot) return selectedSlot.dayLabel;
    return todaySlots.length > 0 ? "Today" : "Tomorrow";
  });
  const activeDay: DayKey = selectedSlot ? selectedSlot.dayLabel : day;
  const daySlots = activeDay === "Today" ? todaySlots : tomorrowSlots;

  const periods = (["Morning", "Afternoon", "Evening"] as const).filter((p) =>
    daySlots.some((s) => slotPeriod(s.label) === p),
  );
  const [period, setPeriod] = useState<PeriodKey>(() =>
    selectedSlot ? slotPeriod(selectedSlot.label) : (periods[0] ?? "Morning"),
  );
  const usePeriodTabs = daySlots.length > 12 && periods.length > 1;
  const activePeriod = periods.includes(period) ? period : (periods[0] ?? "Morning");
  const visibleSlots = usePeriodTabs ? daySlots.filter((s) => slotPeriod(s.label) === activePeriod) : daySlots;

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="font-bold" id={`${errorId}-legend`}>
          Pickup time
        </legend>
        {slots.length > 0 && (
          <div role="group" aria-label="Pickup day" className="inline-flex rounded-md border border-border bg-muted p-0.5">
            {(["Today", "Tomorrow"] as const).map((d) => {
              const count = d === "Today" ? todaySlots.length : tomorrowSlots.length;
              const pressed = activeDay === d;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={pressed}
                  disabled={count === 0}
                  onClick={() => {
                    setDay(d);
                    const nextSlots = d === "Today" ? todaySlots : tomorrowSlots;
                    const first = nextSlots[0];
                    if (first) setPeriod(slotPeriod(first.label));
                  }}
                  className="min-h-9 cursor-pointer rounded-[5px] px-3 text-xs font-semibold text-muted-foreground motion-safe:transition-[background-color,color,box-shadow] duration-150 hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-card disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {d}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
          {error}
        </p>
      )}

      {slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pickup times are open right now. Please check back later.</p>
      ) : (
        <>
          {usePeriodTabs && (
            <div role="group" aria-label="Time of day" className="flex gap-1.5 border-b border-border pb-2">
              {periods.map((p) => {
                const pressed = activePeriod === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setPeriod(p)}
                    className="min-h-9 cursor-pointer rounded-md px-3 text-xs font-semibold text-muted-foreground motion-safe:transition-colors duration-150 hover:bg-muted hover:text-foreground aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          )}

          {daySlots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {activeDay === "Today" ? "No pickup times left today. Try tomorrow." : "No pickup times tomorrow."}
            </p>
          ) : (
            <div role="group" aria-label={`${activeDay} pickup slots`} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {visibleSlots.map((slot) => (
                <label
                  key={slot.at}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md border border-input bg-card px-2.5 text-sm font-semibold tabular-nums motion-safe:transition-colors duration-150 hover:border-primary/60 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
                >
                  <input
                    type="radio"
                    name={name}
                    value={slot.at}
                    checked={value === slot.at}
                    onChange={() => onChange(slot.at)}
                    className="sr-only"
                  />
                  <span>{slot.label}</span>
                  {slot.remaining <= 3 && <span className="text-[11px] opacity-80">({slot.remaining})</span>}
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
