"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { setStaffPasswordAction } from "@/app/(site)/admin/staff/actions";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-state";
import { PASSWORD_PATTERN, PASSWORD_RULES } from "@/lib/validation/auth";

const initialState: AdminFormState = { attempt: 0 };

/** Give a staff member a new password. Existing sessions stay signed in (deactivate to cut access). */
export function StaffPasswordForm({ staffId, name }: { staffId: string; name: string }) {
  const [state, action, pending] = useActionState(setStaffPasswordAction, initialState);
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // Clear the fields once per successful save (state adjusted during render, not in an effect).
  const [clearedFor, setClearedFor] = useState(0);
  if (state.ok && state.attempt !== clearedFor) {
    setClearedFor(state.attempt);
    setPassword("");
    setConfirm("");
  }

  useEffect(() => {
    if (state.ok) toast.success(`New password set for ${name}.`);
  }, [state, name]);

  return (
    <form ref={formRef} action={action} aria-labelledby={`${uid}-title`} className="flex max-w-2xl flex-col gap-4">
      <h2 id={`${uid}-title`} className="font-heading text-2xl">
        New password
      </h2>
      <p className="text-sm text-muted-foreground">
        They stay signed in on devices they already use. To cut access at once, deactivate the account.
      </p>
      <input type="hidden" name="targetId" value={staffId} />
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />
      <div className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 shadow-card">
        <TextField
          id="new-password"
          name="password"
          label="New password"
          hint={PASSWORD_RULES}
          type="password"
          revealable
          required
          pattern={PASSWORD_PATTERN}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          errorText={PASSWORD_RULES}
          serverError={state.fieldErrors?.password}
        />
        <TextField
          id="new-password-confirm"
          name="confirm"
          label="New password again"
          type="password"
          revealable
          required
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          errorText="Type the same password again."
          serverError={state.fieldErrors?.confirm}
        />
      </div>
      <div>
        <Button type="submit" variant="outline" size="lg" disabled={pending} aria-busy={pending}>
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          Set new password
        </Button>
      </div>
    </form>
  );
}
