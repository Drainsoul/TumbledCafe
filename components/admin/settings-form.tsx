"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { saveSettingsAction } from "@/app/(site)/admin/settings/actions";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-state";
import { SLOT_LENGTHS } from "@/lib/validation/settings";
import { cn } from "@/lib/utils";

type Day = { closed: boolean; open: string; close: string };
type Initial = {
  hours: Day[];
  slotMinutes: string;
  prepLeadMinutes: string;
  daysAhead: string;
  maxOrdersPerSlot: string;
  deliveryFee: string;
  isAcceptingOrders: boolean;
  timezone: string;
};

const initialState: AdminFormState = { attempt: 0 };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Stored Sunday-first; shown Monday-first. */
const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const timeInput =
  "h-11 w-full min-w-0 rounded-full border border-input bg-card px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="flex items-center gap-1.5 text-sm font-bold text-destructive">
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

/** The store settings form. Fields are controlled so a refused save keeps what was typed. */
export function SettingsForm({ initial }: { initial: Initial }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveSettingsAction, initialState);
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  const [hours, setHours] = useState(initial.hours);
  const [slotMinutes, setSlotMinutes] = useState(initial.slotMinutes);
  const [prepLeadMinutes, setPrepLeadMinutes] = useState(initial.prepLeadMinutes);
  const [daysAhead, setDaysAhead] = useState(initial.daysAhead);
  const [maxOrdersPerSlot, setMaxOrdersPerSlot] = useState(initial.maxOrdersPerSlot);
  const [deliveryFee, setDeliveryFee] = useState(initial.deliveryFee);
  const [accepting, setAccepting] = useState(initial.isAcceptingOrders);

  useEffect(() => {
    if (state.ok) {
      toast.success("Settings saved.");
      router.refresh();
    }
  }, [state, router]);

  const errors = state.fieldErrors ?? {};
  const setDay = (d: number, patch: Partial<Day>) => setHours((list) => list.map((day, i) => (i === d ? { ...day, ...patch } : day)));

  return (
    <form ref={formRef} action={action} aria-labelledby={`${uid}-title`} className="flex max-w-2xl flex-col gap-6">
      <h2 id={`${uid}-title`} className="visually-hidden">
        Store settings
      </h2>
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />

      <section aria-labelledby={`${uid}-taking`} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5 shadow-card">
        <h3 id={`${uid}-taking`} className="font-heading text-2xl">
          Orders
        </h3>
        <div className="flex items-center gap-3">
          <input
            id={`${uid}-accepting`}
            type="checkbox"
            name="isAcceptingOrders"
            checked={accepting}
            onChange={(e) => setAccepting(e.target.checked)}
            aria-describedby={`${uid}-accepting-hint`}
            className="size-5 shrink-0 cursor-pointer accent-primary"
          />
          <label htmlFor={`${uid}-accepting`} className="inline-flex min-h-11 cursor-pointer items-center font-bold">
            Taking orders
          </label>
        </div>
        <p id={`${uid}-accepting-hint`} className="text-sm text-muted-foreground">
          Turn this off to pause online and table orders. Counter sales at the POS still work.
        </p>
      </section>

      <section aria-labelledby={`${uid}-hours`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-card">
        <div className="flex flex-col gap-1">
          <h3 id={`${uid}-hours`} className="font-heading text-2xl">
            Opening hours
          </h3>
          <p className="text-sm text-muted-foreground">
            Times are in {initial.timezone} time, on the quarter hour. Pickups already booked keep their time.
          </p>
        </div>
        {DISPLAY_ORDER.map((d) => {
          const day = hours[d];
          const error = errors[`hours.${d}`];
          const errorId = `${uid}-hours-${d}-error`;
          return (
            <fieldset key={d} className="grid gap-2 border-t border-border pt-4 first-of-type:border-t-0 first-of-type:pt-0 sm:grid-cols-[8rem_1fr_1fr] sm:items-end sm:gap-3">
              <legend className="contents">
                <span className="font-bold sm:self-center">{WEEKDAYS[d]}</span>
              </legend>
              <div className="flex items-center gap-2 sm:col-start-1 sm:row-start-2">
                <input
                  id={`${uid}-closed-${d}`}
                  type="checkbox"
                  name={`hours.${d}.closed`}
                  checked={day.closed}
                  onChange={(e) => setDay(d, { closed: e.target.checked })}
                  className="size-5 shrink-0 cursor-pointer accent-primary"
                />
                <label htmlFor={`${uid}-closed-${d}`} className="inline-flex min-h-11 cursor-pointer items-center pr-2 text-sm font-semibold">
                  Closed<span className="visually-hidden"> on {WEEKDAYS[d]}</span>
                </label>
              </div>
              {(["open", "close"] as const).map((edge) => (
                <div key={edge} className="flex flex-col gap-1.5 sm:row-start-2">
                  <label htmlFor={`${uid}-${edge}-${d}`} className="text-sm font-bold">
                    {edge === "open" ? "Opens" : "Closes"}
                    <span className="visually-hidden"> on {WEEKDAYS[d]}</span>
                  </label>
                  <input
                    id={`${uid}-${edge}-${d}`}
                    type="time"
                    step={900}
                    name={`hours.${d}.${edge}`}
                    value={day[edge]}
                    disabled={day.closed}
                    required={!day.closed}
                    onChange={(e) => setDay(d, { [edge]: e.target.value })}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className={timeInput}
                  />
                </div>
              ))}
              {/* Disabled inputs aren't submitted; keep the times so reopening a day keeps them. */}
              {day.closed && (
                <>
                  <input type="hidden" name={`hours.${d}.open`} value={day.open} />
                  <input type="hidden" name={`hours.${d}.close`} value={day.close} />
                </>
              )}
              <div className="sm:col-span-3">
                <FieldError id={errorId} message={error} />
              </div>
            </fieldset>
          );
        })}
      </section>

      <section aria-labelledby={`${uid}-pickup`} className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 shadow-card">
        <h3 id={`${uid}-pickup`} className="font-heading text-2xl">
          Pickup slots
        </h3>
        <fieldset className="flex flex-col gap-2" aria-describedby={errors.slotMinutes ? `${uid}-slot-error` : undefined}>
          <legend className="mb-1 text-sm font-bold">Slot length</legend>
          <div className="flex flex-wrap gap-2">
            {SLOT_LENGTHS.map((n) => (
              <label
                key={n}
                className={cn(
                  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors duration-200 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                  slotMinutes === String(n) ? "border-primary bg-secondary" : "border-input bg-card hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="slotMinutes"
                  value={n}
                  checked={slotMinutes === String(n)}
                  onChange={() => setSlotMinutes(String(n))}
                  className="accent-primary"
                />
                {n} min
              </label>
            ))}
          </div>
          <FieldError id={`${uid}-slot-error`} message={errors.slotMinutes} />
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-3">
          <TextField
            id="prep-lead"
            name="prepLeadMinutes"
            label="Prep time"
            hint="Earliest pickup is this long from now."
            type="number"
            inputMode="numeric"
            min={0}
            max={240}
            required
            suffix="min"
            value={prepLeadMinutes}
            onChange={(e) => setPrepLeadMinutes(e.target.value)}
            errorText="Between 0 and 240 minutes."
            serverError={errors.prepLeadMinutes}
          />
          <TextField
            id="days-ahead"
            name="daysAhead"
            label="Days ahead"
            hint="How far ahead people can book."
            type="number"
            inputMode="numeric"
            min={1}
            max={7}
            required
            suffix="days"
            value={daysAhead}
            onChange={(e) => setDaysAhead(e.target.value)}
            errorText="Between 1 and 7 days."
            serverError={errors.daysAhead}
          />
          <TextField
            id="max-per-slot"
            name="maxOrdersPerSlot"
            label="Orders per slot"
            hint="A slot is full after this many."
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            required
            value={maxOrdersPerSlot}
            onChange={(e) => setMaxOrdersPerSlot(e.target.value)}
            errorText="Between 1 and 100 orders."
            serverError={errors.maxOrdersPerSlot}
          />
        </div>
      </section>

      <section aria-labelledby={`${uid}-delivery`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-card">
        <h3 id={`${uid}-delivery`} className="font-heading text-2xl">
          Delivery
        </h3>
        <TextField
          id="delivery-fee"
          name="deliveryFee"
          label="Delivery fee (₱)"
          hint="Added to every delivery order. Up to ₱1,000; 0 for free delivery."
          inputMode="decimal"
          pattern="₱?\s*[0-9,]+(\.[0-9]{1,2})?"
          required
          value={deliveryFee}
          onChange={(e) => setDeliveryFee(e.target.value)}
          errorText="Enter an amount like 49 or 49.50."
          serverError={errors.deliveryFee}
          className="max-w-48"
        />
      </section>

      <div>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          Save settings
        </Button>
      </div>
    </form>
  );
}
