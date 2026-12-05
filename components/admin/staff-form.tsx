"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { createStaffAction, updateStaffAction } from "@/app/(site)/admin/staff/actions";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-state";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { PASSWORD_PATTERN, PASSWORD_RULES } from "@/lib/validation/auth";

const initialState: AdminFormState = { attempt: 0 };

type Props = { roles: readonly Role[] } & ({ mode: "create" } | { mode: "edit"; staff: { id: string; fullName: string; role: Role } });

/** Create a staff account, or edit a staff member's name and role. */
export function StaffForm(props: Props) {
  const router = useRouter();
  const editing = props.mode === "edit";
  const [state, action, pending] = useActionState(editing ? updateStaffAction : createStaffAction, initialState);
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  const [fullName, setFullName] = useState(editing ? props.staff.fullName : "");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>(editing ? props.staff.role : "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    if (!state.ok) return;
    if (editing) {
      toast.success("Saved.");
      router.refresh();
    } else {
      toast.success(`${fullName} can log in now.`);
      router.push("/admin/staff");
    }
    // Only react to a new result, not to typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const errors = state.fieldErrors ?? {};
  const roleError = errors.role;

  return (
    <form ref={formRef} action={action} aria-labelledby={`${uid}-title`} className="flex max-w-2xl flex-col gap-6">
      <h2 id={`${uid}-title`} className={editing ? "font-heading text-2xl" : "visually-hidden"}>
        {editing ? "Name and role" : "New staff account"}
      </h2>
      {editing && <input type="hidden" name="targetId" value={props.staff.id} />}
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />

      <div className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 shadow-card">
        <TextField
          id="staff-name"
          name="fullName"
          label="Full name"
          required
          minLength={2}
          maxLength={80}
          autoComplete="off"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          errorText="Enter their name."
          serverError={errors.fullName}
        />
        {!editing && (
          <TextField
            id="staff-email"
            name="email"
            label="Email"
            hint="They log in with this."
            type="email"
            required
            autoComplete="off"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            errorText="Enter an email address in the format you@example.com."
            serverError={errors.email}
          />
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-role`} className="text-sm font-bold">
            Role
          </label>
          {editing && (
            <p id={`${uid}-role-hint`} className="text-sm text-muted-foreground">
              They&apos;ll see their new screens after they log in again.
            </p>
          )}
          <select
            id={`${uid}-role`}
            name="role"
            required
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-invalid={roleError ? true : undefined}
            aria-describedby={[editing && `${uid}-role-hint`, roleError && `${uid}-role-error`].filter(Boolean).join(" ") || undefined}
            className="h-11 w-full max-w-xs cursor-pointer rounded-full border border-input bg-card px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
          >
            <option value="" disabled>
              Choose a role
            </option>
            {props.roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          {roleError && (
            <p id={`${uid}-role-error`} className="flex items-center gap-1.5 text-sm font-bold text-destructive">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              {roleError}
            </p>
          )}
        </div>

        {!editing && (
          <>
            <TextField
              id="staff-password"
              name="password"
              label="Password"
              hint={`${PASSWORD_RULES} Tell them this password; they can't reset it by email.`}
              type="password"
              revealable
              required
              pattern={PASSWORD_PATTERN}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              errorText={PASSWORD_RULES}
              serverError={errors.password}
            />
            <TextField
              id="staff-confirm"
              name="confirm"
              label="Password again"
              type="password"
              revealable
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              errorText="Type the same password again."
              serverError={errors.confirm}
            />
          </>
        )}
      </div>

      <div>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {editing ? "Save changes" : "Create account"}
        </Button>
      </div>
    </form>
  );
}
