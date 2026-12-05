"use client";

import { useActionState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo-accounts";
import { demoLoginAction, loginAction, type AuthFormState } from "../actions";

const initial: AuthFormState = { attempt: 0 };

export function LoginForm({ demoEnabled = false }: { demoEnabled?: boolean }) {
  const [state, action, pending] = useActionState(loginAction, initial);
  const [demoState, demoAction, demoPending] = useActionState(demoLoginAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "/";
  useFormA11y(formRef);

  const alertMessage = demoState.message ?? state.message;
  const alertVersion = demoState.attempt + state.attempt;

  return (
    <div className="flex flex-col gap-6">
      <form ref={formRef} action={action} className="flex flex-col gap-5">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <FormAlert message={alertMessage} version={alertVersion} />
        <TextField
          id="email"
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          required
          defaultValue={state.values?.email}
          errorText="Enter an email address in the format you@example.com."
          serverError={state.fieldErrors?.email}
        />
        <TextField
          id="password"
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          enterKeyHint="done"
          required
          revealable
          errorText="Enter your password."
          serverError={state.fieldErrors?.password}
        />
        <Button type="submit" size="lg" disabled={pending || demoPending} className="w-full">
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </form>

      {demoEnabled && (
        <div className="flex flex-col gap-3 border-t border-border pt-5">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Or log in with a test account
          </p>
          <form action={demoAction} className="grid grid-cols-2 gap-2">
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="submit"
                name="demoEmail"
                value={account.email}
                disabled={pending || demoPending}
                className="flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-md border border-border bg-background px-3 py-2 text-left motion-safe:transition-[border-color,background-color,transform] duration-150 hover:border-primary/50 hover:bg-card motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="text-sm font-semibold text-foreground">{account.label}</span>
                <span className="w-full truncate text-[11px] text-muted-foreground">{account.email}</span>
              </button>
            ))}
          </form>
        </div>
      )}
    </div>
  );
}
