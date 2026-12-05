"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { addShiftAction } from "@/app/(site)/admin/shifts/actions";
import { FormAlert } from "@/components/forms/form-alert";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-state";

const initialState: AdminFormState = { attempt: 0 };
const control =
  "h-11 w-full min-w-0 rounded-md border border-input bg-card px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-sm font-bold text-destructive">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

/** Add one shift. Fields stay filled after a refusal; the time fields clear after a success. */
export function ShiftForm({ staff, defaultDate }: { staff: { id: string; label: string }[]; defaultDate: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(addShiftAction, initialState);
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);
  const [userId, setUserId] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [start, setStart] = useState("07:00");
  const [end, setEnd] = useState("15:00");
  const [note, setNote] = useState("");
  const [clearedFor, setClearedFor] = useState(0);
  if (state.ok && state.attempt !== clearedFor) {
    setClearedFor(state.attempt);
    setNote("");
  }

  useEffect(() => {
    if (!state.ok) return;
    toast.success("Shift added.");
    router.refresh();
  }, [state, router]);

  const e = state.fieldErrors ?? {};
  const aria = (name: string) => (e[name] ? { "aria-invalid": true as const, "aria-describedby": `${uid}-${name}-error` } : {});

  return (
    <form ref={formRef} action={action} aria-labelledby={`${uid}-title`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-card">
      <h2 id={`${uid}-title`} className="font-heading text-2xl">
        Add a shift
      </h2>
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <Field id={`${uid}-userId`} label="Who" error={e.userId}>
          <select id={`${uid}-userId`} name="userId" required value={userId} onChange={(ev) => setUserId(ev.target.value)} className={`${control} cursor-pointer`} {...aria("userId")}>
            <option value="" disabled>
              Choose a person
            </option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${uid}-date`} label="Date" error={e.date}>
          <input id={`${uid}-date`} type="date" name="date" required value={date} onChange={(ev) => setDate(ev.target.value)} className={control} {...aria("date")} />
        </Field>
        <Field id={`${uid}-start`} label="Starts" error={e.start}>
          <input id={`${uid}-start`} type="time" step={900} name="start" required value={start} onChange={(ev) => setStart(ev.target.value)} className={control} {...aria("start")} />
        </Field>
        <Field id={`${uid}-end`} label="Ends" error={e.end}>
          <input id={`${uid}-end`} type="time" step={900} name="end" required value={end} onChange={(ev) => setEnd(ev.target.value)} className={control} {...aria("end")} />
        </Field>
      </div>
      <Field id={`${uid}-note`} label="Note (optional)" error={e.note}>
        <input id={`${uid}-note`} name="note" maxLength={120} value={note} onChange={(ev) => setNote(ev.target.value)} className={control} {...aria("note")} />
      </Field>
      <div>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          Add shift
        </Button>
      </div>
    </form>
  );
}
