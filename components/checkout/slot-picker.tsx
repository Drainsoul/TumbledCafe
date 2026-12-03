"use client";

import { useId } from "react";
import { CircleAlert } from "lucide-react";
import type { CheckoutSlot } from "./checkout-form";

/** Pickup times as native radios styled like pills, grouped Today / Tomorrow. Full and past slots never appear. */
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
  const days = (["Today", "Tomorrow"] as const).map((day) => ({ day, slots: slots.filter((s) => s.dayLabel === day) }));
  return (
    <fieldset className="flex flex-col gap-4" aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined}>
      <legend className="mb-1 font-bold" id={`${errorId}-legend`}>
        Pickup time
      </legend>
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
          {error}
        </p>
      )}
      {slots.length === 0 && <p className="text-muted-foreground">No pickup times are open right now. Please check back later.</p>}
      {days.map(({ day, slots: daySlots }) => (
        <div key={day} role="group" aria-label={day} className="flex flex-col gap-2">
          <p className="text-sm font-bold text-muted-foreground" aria-hidden="true">
            {day}
          </p>
          {daySlots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {day === "Today" ? "No pickup times left today. Try tomorrow." : "No pickup times tomorrow."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {daySlots.map((slot) => (
                <label
                  key={slot.at}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-input bg-card px-4 font-bold transition-colors duration-200 hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
                >
                  <input
                    type="radio"
                    name={name}
                    value={slot.at}
                    checked={value === slot.at}
                    onChange={() => onChange(slot.at)}
                    className="sr-only"
                  />
                  {slot.label}
                  {slot.remaining <= 3 && <span className="text-xs font-semibold opacity-80">· {slot.remaining} left</span>}
                </label>
              ))}
            </div>
          )}
        </div>
      ))}
    </fieldset>
  );
}
